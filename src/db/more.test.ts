import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from './db'
import { addBook, deleteBooks, updateBooks } from './books'
import { backupReminder, markBackupDone, snoozeBackup } from './backup'
import { applyCompletion, canComplete, findCompletion } from './complete'
import type { Book } from './types'

beforeEach(async () => {
  localStorage.clear()
  await db.delete()
  await db.open()
})
afterEach(() => vi.unstubAllGlobals())
const DAY = 86_400_000

describe('più libri insieme', () => {
  it('cambia solo il dato scelto e solo ai libri scelti', async () => {
    const [a, b, c] = [await addBook({ title: 'A', author: 'X', genre: 'Storia', notes: 'mia' }), await addBook({ title: 'B', author: 'X' }), await addBook({ title: 'C', author: 'X', genre: 'Arte' })]
    await updateBooks([a, b], { genre: 'Gialli' })
    expect(await db.books.get(a)).toMatchObject({ genre: 'Gialli', notes: 'mia' })
    expect((await db.books.get(b))!.genre).toBe('Gialli')
    expect((await db.books.get(c))!.genre).toBe('Arte')
    await updateBooks([a], { genre: undefined })
    expect((await db.books.get(a))!.genre).toBeUndefined()
    await deleteBooks([a, b])
    expect((await db.books.toArray()).map((x) => x.title)).toEqual(['C'])
  })
})

describe('completa dal codice', () => {
  const stub = (title: string, author: string) =>
    vi.stubGlobal('fetch', async (url: string) => ({
      ok: true,
      json: async () => (url.includes('id=') ? { dewey: '853.92 NARRATIVA ITALIANA', size: '238 p.' } : { books: [{ id: 'PAR1244199', title: `${title} / x`, author, published: 'Torino : Einaudi, 2017', type: 'Testo a stampa' }] }),
    }))
  const book = async (extra = {}) => (await db.books.get(await addBook({ title: 'Accendimi', author: 'Marco Presta', ...extra }))) as Book

  it('aggiunge quello che manca e non tocca il resto', async () => {
    stub('Accendimi', 'Presta, Marco')
    const b = await book({ genre: 'Umorismo', year: 2018 })
    expect(canComplete(b)).toBe(true)
    const r = (await findCompletion(b, '9788806236083'))!
    expect(r.other).toBeUndefined()
    expect(r.add).toEqual({ isbn: '9788806236083', publisher: 'Einaudi', pages: 238 })
    await applyCompletion(b.id, r.add)
    expect(await db.books.get(b.id)).toMatchObject({ genre: 'Umorismo', year: 2018, pages: 238, isbn: '9788806236083' })
  })
  it('avvisa se il codice è di un altro libro o è già usato', async () => {
    stub('Seta', 'Baricco, Alessandro')
    const b = await book()
    expect((await findCompletion(b, '9788806236083'))!.other?.title).toBe('Seta')
    await addBook({ title: 'Altro', author: 'Y', isbn: '9788806236083' })
    expect(await findCompletion(b, '9788806236083')).toEqual({ add: {}, takenBy: 'Altro' })
  })
})

describe('promemoria del backup', () => {
  const b = (days: number, sample = false) => ({ createdAt: Date.now() - days * DAY, sample }) as Book
  it('compare dopo un mese, si rimanda di una settimana, sparisce dopo il backup', () => {
    expect(backupReminder([b(5)])).toBeNull()
    expect(backupReminder([b(90, true)])).toBeNull()
    expect(backupReminder([b(40), b(2)])).toEqual({ never: true, added: 2 })
    snoozeBackup()
    expect(backupReminder([b(40)])).toBeNull()
    expect(backupReminder([b(40)], Date.now() + 8 * DAY)).not.toBeNull()
    localStorage.clear()
    markBackupDone(Date.now() - 31 * DAY)
    expect(backupReminder([b(40), b(2)])).toEqual({ never: false, added: 1 })
    markBackupDone()
    expect(backupReminder([b(40)])).toBeNull()
  })
})
