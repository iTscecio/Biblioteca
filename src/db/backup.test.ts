import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from './db'
import { addBook } from './books'
import { addRoom, addUnit } from './structure'
import { BackupError, createBackup, mergeBackup, parseBackup, replaceWithBackup } from './backup'
import { newScan, resolveScan, saveScans, withDuplicate } from './codici'

beforeEach(async () => {
  await db.delete()
  await db.open()
})
const text = (f: File) => new Promise<string>((ok) => {
  const r = new FileReader()
  r.onload = () => ok(String(r.result))
  r.readAsText(f)
})
async function library() {
  const room = await addRoom('Soggiorno')
  const unit = await addUnit({ roomId: room, name: 'Libreria', kind: 'ante', cols: 2, rows: 3 })
  return unit
}

describe('backup', () => {
  it('dopo «sostituisci tutto» torna tutto, copertine comprese', async () => {
    const unit = await library()
    // fake-indexeddb non conserva i Blob di jsdom: la copertina si passa dal file.
    await addBook({ title: 'Seta', author: 'Alessandro Baricco', unitId: unit, cell: 'A1' })
    const b = parseBackup(await text(await createBackup()))
    b.covers = [{ id: 'c1', createdAt: 1, type: 'image/jpeg', data: btoa('foto') }]
    b.books[0].coverId = 'c1'
    await db.books.clear()
    await addBook({ title: 'Altro', author: 'Qualcuno' })
    expect(await replaceWithBackup(b)).toBe(1)
    expect((await db.books.toArray()).map((x) => [x.title, x.unitId, x.coverId])).toEqual([['Seta', unit, 'c1']])
    expect(await db.covers.count()).toBe(1)
  })

  it('«aggiungi quelli che mancano» non crea doppioni né mobili doppi', async () => {
    const unit = await library()
    await addBook({ title: 'Seta', author: 'Alessandro Baricco', unitId: unit, cell: 'A1' })
    await addBook({ title: 'Momo', author: 'Michael Ende', unitId: unit, cell: 'B2' })
    const b = parseBackup(await text(await createBackup()))
    // Telefono nuovo: stessa struttura ma codici diversi, e un libro già riscritto a mano.
    await Promise.all([db.books.clear(), db.rooms.clear(), db.units.clear()])
    const unit2 = await library()
    await addBook({ title: 'SETA', author: 'Alessandro Baricco' })
    expect(await mergeBackup(b)).toBe(1)
    expect(await db.units.count()).toBe(1)
    expect((await db.books.toArray()).find((x) => x.title === 'Momo')).toMatchObject({ unitId: unit2, cell: 'B2' })
    expect(await mergeBackup(b)).toBe(0)
  })

  it('un file sbagliato o rovinato non tocca niente', async () => {
    expect(() => parseBackup('ciao')).toThrow(BackupError)
    expect(() => parseBackup('{"app":"altro"}')).toThrow(BackupError)
    expect(() => parseBackup('{"app":"biblioteca","version":1,"books":[{"id":"1"}]}')).toThrow(BackupError)
  })
})

describe('codici letti', () => {
  it('libro di un club: si completa a mano, il codice resta e la volta dopo si riconosce', async () => {
    const club = await resolveScan(newScan('8022264121538'))
    expect(club.status).toBe('club')
    const done = await withDuplicate({ ...club, title: "Mucchio d'ossa", author: 'Stephen King' })
    const { added } = await saveScans([done], { genre: 'Gialli', age: 'Adulti' })
    expect(await db.books.get(added[0])).toMatchObject({ clubCode: '8022264121538', genre: 'Gialli', ageMin: 18 })
    expect((await db.books.get(added[0]))!.isbn).toBeUndefined()
    expect((await resolveScan(newScan('8022264121538'))).status).toBe('dup')
  })
  it('se il libro c’era già dalla foto, gli lega il codice del club', async () => {
    const id = await addBook({ title: "Mucchio d'ossa", author: 'Stephen King' })
    expect((await withDuplicate({ ...newScan('8022264121538'), title: "Mucchio d'ossa", author: 'Stephen King' })).status).toBe('dup')
    expect((await db.books.get(id))!.clubCode).toBe('8022264121538')
  })

  it('riconosce un libro che c’è già anche senza internet, e lo salva solo come copia', async () => {
    vi.stubGlobal('fetch', async () => Promise.reject(new TypeError('rete')))
    const id = await addBook({ title: 'Seta', author: 'Alessandro Baricco', isbn: '9788882742171' })
    const item = await resolveScan(newScan('9788882742171'))
    expect(item).toMatchObject({ status: 'dup', dupOfId: id, selected: false })
    expect(await saveScans([item])).toEqual({ added: [], copies: 0 })
    expect(await saveScans([{ ...item, selected: true }])).toEqual({ added: [], copies: 1 })
    expect((await db.books.get(id))!.copies).toBe(2)
    vi.unstubAllGlobals()
  })
})

describe('ripiano dei libri letti', () => {
  it('ogni libro va nel ripiano scelto quando è stato letto', async () => {
    const ready = (isbn: string, title: string, cell: string) => ({ ...newScan(isbn, { unitId: 'u', cell }), status: 'ok' as const, title, author: 'Autore', selected: true })
    await saveScans([ready('9788806229641', 'Primo', 'A2'), ready('9788804668237', 'Secondo', 'A3')])
    const saved = await db.books.toArray()
    expect(saved.find((b) => b.title === 'Primo')?.cell).toBe('A2')
    expect(saved.find((b) => b.title === 'Secondo')?.cell).toBe('A3')
  })
})
