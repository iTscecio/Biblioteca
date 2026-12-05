import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { addBook, deleteBook, findDuplicates, saveCover, updateBook, validateBook, locationLabel } from './books'
import { addRoom, addUnit, deleteRoom, deleteUnit, updateUnit, booksOutside } from './structure'
import { ensureFirstRun, removeSamples } from './sample'
import { formatIsbn, normalizeIsbn } from '../lib/isbn'
import { ageLabel } from '../lib/text'
import type { BookInput } from './types'

const base = (over: Partial<BookInput> = {}): BookInput => ({ title: 'Il barone rampante', author: 'Italo Calvino', ...over })

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('ISBN', () => {
  it('riconosce un ISBN-13 valido e lo pulisce', () => {
    expect(normalizeIsbn('978-0-306-40615-7')).toEqual({ value: '9780306406157', valid: true })
  })
  it('converte un ISBN-10 valido in ISBN-13', () => {
    expect(normalizeIsbn('0-306-40615-2')).toEqual({ value: '9780306406157', valid: true })
  })
  it('segnala un ISBN con il controllo sbagliato', () => {
    expect(normalizeIsbn('9788804668291').valid).toBe(false)
  })
  it('formatta per la lettura', () => {
    expect(formatIsbn('9788804668290')).toBe('978-88-046-6829-0')
  })
})

describe('validazione', () => {
  it('chiede solo titolo e autore', () => {
    expect(validateBook({ title: ' ', author: '' }).errors).toEqual({ title: 'Scrivi il titolo', author: 'Scrivi l’autore' })
    expect(validateBook(base()).errors).toEqual({})
  })
  it('controlla anno, pagine ed età', () => {
    const { errors } = validateBook(base({ year: 3000, pages: 0, ageMin: 14, ageMax: 10 }))
    expect(Object.keys(errors).sort()).toEqual(['age', 'pages', 'year'])
  })
  it('un ISBN sbagliato è un avviso, non un blocco', () => {
    const r = validateBook(base({ isbn: '123' }))
    expect(r.errors).toEqual({})
    expect(r.warnings.isbn).toBeTruthy()
  })
})

describe('libri', () => {
  it('aggiunge, modifica ed elimina un libro con la sua copertina', async () => {
    const coverId = await saveCover(new Blob(['x']))
    const id = await addBook(base({ coverId, isbn: '978 88 04 66829 0', publisher: '  ' }))
    let book = await db.books.get(id)
    expect(book).toMatchObject({ title: 'Il barone rampante', isbn: '9788804668290', copies: 1, coverId })
    expect(book?.publisher).toBeUndefined()

    const newCover = await saveCover(new Blob(['y']))
    await updateBook(id, { ...book!, coverId: newCover, readingStatus: 'letto' })
    book = await db.books.get(id)
    expect(book?.readingStatus).toBe('letto')
    expect(await db.covers.get(coverId)).toBeUndefined() // la vecchia copertina è stata tolta

    await deleteBook(id)
    expect(await db.books.count()).toBe(0)
    expect(await db.covers.count()).toBe(0)
  })

  it('trova i doppioni per ISBN (anche scritto a 10 cifre) e per titolo + autore', async () => {
    await addBook(base({ isbn: '9780306406157' }))
    expect(await findDuplicates({ title: 'Altro', author: 'Altro', isbn: '0306406152' })).toHaveLength(1)
    expect(await findDuplicates({ title: 'il BARONE rampante!', author: 'italo calvino' })).toHaveLength(1)
    expect(await findDuplicates({ title: 'Il visconte dimezzato', author: 'Italo Calvino' })).toHaveLength(0)
  })

  it('non segnala come doppione il libro che si sta modificando', async () => {
    const id = await addBook(base())
    expect(await findDuplicates(base(), id)).toHaveLength(0)
  })
})

describe('struttura della libreria', () => {
  it('riducendo i ripiani, i libri dei vani tolti passano in «Senza posizione»', async () => {
    const roomId = await addRoom('Soggiorno')
    const unitId = await addUnit({ roomId, name: 'Libreria', kind: 'ante', cols: 2, rows: 3 })
    const keep = await addBook(base({ unitId, cell: 'A1' }))
    const lost = await addBook(base({ title: 'Altro', unitId, cell: 'B3' }))

    expect((await booksOutside(unitId, { cols: 2, rows: 2, kind: 'ante' })).map((b) => b.id)).toEqual([lost])
    expect(await updateUnit(unitId, { rows: 2 })).toBe(1)
    expect((await db.books.get(keep))?.unitId).toBe(unitId)
    const lostBook = await db.books.get(lost)
    expect(lostBook?.unitId).toBeUndefined()
    expect(lostBook?.cell).toBeUndefined()
    expect(await db.books.count()).toBe(2) // nessun libro cancellato
  })

  it('una mensola ha un solo spazio e non ha vani', async () => {
    const roomId = await addRoom('Studio')
    const unitId = await addUnit({ roomId, name: 'Mensola', kind: 'mensola', cols: 4, rows: 4 })
    expect(await db.units.get(unitId)).toMatchObject({ cols: 1, rows: 1 })
  })

  it('togliendo un mobile o una stanza i libri restano', async () => {
    const roomId = await addRoom('Cameretta')
    const u1 = await addUnit({ roomId, name: 'Mensola', kind: 'mensola' })
    const u2 = await addUnit({ roomId, name: 'Libreria', kind: 'aperta', cols: 1, rows: 4 })
    await addBook(base({ unitId: u1 }))
    await addBook(base({ title: 'B', unitId: u2, cell: 'A4' }))
    expect(await deleteUnit(u1)).toBe(1)
    expect(await deleteRoom(roomId)).toBe(1)
    expect(await db.units.count()).toBe(0)
    expect(await db.books.filter((b) => !b.unitId).count()).toBe(2)
  })

  it('descrive la posizione per esteso', async () => {
    const roomId = await addRoom('Soggiorno')
    const unitId = await addUnit({ roomId, name: 'Libreria a due ante', kind: 'ante' })
    const units = await db.units.toArray()
    const rooms = await db.rooms.toArray()
    expect(locationLabel({ unitId, cell: 'B2', slot: 3 }, units, rooms)).toBe('Soggiorno · Libreria a due ante · vano B2 · 3° da sinistra')
    expect(locationLabel({}, units, rooms)).toBeUndefined()
  })
})

describe('primo avvio ed esempi', () => {
  it('crea struttura e libri di esempio una sola volta, e li toglie con un tocco', async () => {
    expect(await ensureFirstRun()).toBe(true)
    expect(await ensureFirstRun()).toBe(false)
    expect(await db.units.count()).toBe(3)
    const n = await db.books.count()
    expect(n).toBeGreaterThan(0)
    await addBook(base())
    expect(await removeSamples()).toBe(n)
    expect(await db.books.count()).toBe(1) // il libro vero resta
    expect(await db.units.count()).toBe(3) // la struttura resta
  })
})

describe('fascia d’età', () => {
  it('ha etichette leggibili', () => {
    expect(ageLabel(10, 14)).toBe('10–14 anni')
    expect(ageLabel(15)).toBe('15+ anni')
    expect(ageLabel(18)).toBe('Adulti')
    expect(ageLabel()).toBeUndefined()
  })
})
