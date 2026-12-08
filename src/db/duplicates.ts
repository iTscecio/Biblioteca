import { db } from './db'
import type { Book } from './types'
import { normalizeText } from '../lib/text'

/** Controllo doppioni (IMPR-023): stesso libro inserito più volte. */
export type DuplicateGroup = { key: string; why: string; books: Book[] }

const titleKey = (b: Book) => {
  const [t, a] = [normalizeText(b.title), normalizeText(b.author)]
  return t && a ? `${t}|${a}` : undefined
}
const areDistinct = (a: Book, b: Book) => !!(a.distinctFrom?.includes(b.id) || b.distinctFrom?.includes(a.id))

const FIELDS = ['coverId', 'isbn', 'clubCode', 'publisher', 'genre', 'year', 'pages', 'readingStatus', 'unitId', 'notes'] as const
const filled = (b: Book) => FIELDS.filter((f) => b[f]).length + (b.ageMin != null || b.ageMax != null ? 1 : 0)

/**
 * Gruppi di libri uguali: stesso codice (ISBN o club) oppure stesso titolo e autore.
 * Restano fuori i libri di esempio e le copie che l'utente ha confermato come vere.
 * In ogni gruppo il primo è il più completo.
 */
export function duplicateGroups(all: Book[]): DuplicateGroup[] {
  const books = all.filter((b) => !b.sample)
  const links = new Map<string, Book[]>()
  const pairs: [Book, Book][] = []
  for (const keyOf of [(b: Book) => b.isbn, (b: Book) => b.clubCode, titleKey]) {
    const same = new Map<string, Book[]>()
    for (const b of books) {
      const k = keyOf(b)
      if (k) same.set(k, [...(same.get(k) ?? []), b])
    }
    for (const list of same.values()) {
      list.forEach((a, i) =>
        list.slice(i + 1).forEach((b) => {
          if (areDistinct(a, b)) return
          pairs.push([a, b])
          links.set(a.id, [...(links.get(a.id) ?? []), b])
          links.set(b.id, [...(links.get(b.id) ?? []), a])
        }),
      )
    }
  }
  const seen = new Set<string>()
  const groups: DuplicateGroup[] = []
  for (const [first] of pairs) {
    if (seen.has(first.id)) continue
    const found = new Map([[first.id, first]])
    for (const b of found.values()) for (const x of links.get(b.id) ?? []) found.set(x.id, x)
    for (const id of found.keys()) seen.add(id)
    let list = [...found.values()]
    // Se dentro ci sono copie vere non si uniscono tutte: si guarda una coppia alla volta.
    if (list.some((a) => list.some((b) => areDistinct(a, b)))) list = pairs.find(([a]) => found.has(a.id))!
    list = [...list].sort((a, b) => filled(b) - filled(a) || a.createdAt - b.createdAt)
    const every = (f: (b: Book) => string | undefined) => !!f(list[0]) && list.every((b) => f(b) === f(list[0]))
    const why = every((b) => b.isbn) ? 'stesso ISBN' : every((b) => b.clubCode) ? 'stesso codice' : every(titleKey) ? 'stesso titolo e autore' : 'stesso libro'
    groups.push({ key: list.map((b) => b.id).sort().join('|'), why, books: list })
  }
  return groups
}

/** La scheda da tenere con i dati che le mancano presi dalle altre. Quello che c'è già non cambia; le note si sommano. */
export function mergedBook(keep: Book, others: Book[]): { book: Book; gained: string[] } {
  const book = { ...keep }
  const gained = new Set<string>()
  for (const o of others) {
    const take = (label: string, missing: boolean, patch: Partial<Book>) => {
      if (!missing || Object.values(patch).every((v) => v == null)) return
      Object.assign(book, patch)
      gained.add(label)
    }
    take('copertina', !book.coverId, { coverId: o.coverId })
    take('ISBN', !book.isbn, { isbn: o.isbn })
    take('codice del club', !book.clubCode, { clubCode: o.clubCode })
    take('casa editrice', !book.publisher, { publisher: o.publisher })
    take('genere', !book.genre, { genre: o.genre })
    take('anno', !book.year, { year: o.year })
    take('pagine', !book.pages, { pages: o.pages })
    take('età', book.ageMin == null && book.ageMax == null, { ageMin: o.ageMin, ageMax: o.ageMax })
    take('stato di lettura', !book.readingStatus, { readingStatus: o.readingStatus })
    take('posizione', !book.unitId, { unitId: o.unitId, cell: o.unitId && o.cell, slot: o.unitId ? o.slot : undefined })
    if (o.notes && !book.notes?.includes(o.notes)) {
      book.notes = book.notes ? `${book.notes}\n${o.notes}` : o.notes
      gained.add('note')
    }
    book.copies = Math.max(book.copies, o.copies)
    if (o.distinctFrom) book.distinctFrom = [...new Set([...(book.distinctFrom ?? []), ...o.distinctFrom])]
  }
  return { book, gained: [...gained] }
}

/** Unisce le schede in quella scelta ed elimina le altre. Se qualcosa va storto non cambia niente. */
export async function mergeDuplicates(keepId: string, ids: string[]): Promise<void> {
  await db.transaction('rw', db.books, db.covers, async () => {
    const found = (await db.books.bulkGet(ids)).filter((b): b is Book => !!b)
    const keep = found.find((b) => b.id === keepId)
    if (!keep) throw new Error('Libro non trovato')
    const others = found.filter((b) => b.id !== keepId)
    const { book } = mergedBook(keep, others)
    await db.books.put({ ...book, updatedAt: Date.now() })
    await db.books.bulkDelete(others.map((b) => b.id))
    await db.covers.bulkDelete(others.map((b) => b.coverId).filter((c): c is string => !!c && c !== book.coverId))
  })
}

/** «Sono copie vere»: restano tutte e non si propongono più. */
export async function keepAsCopies(ids: string[]): Promise<void> {
  await db.transaction('rw', db.books, async () => {
    for (const b of await db.books.bulkGet(ids)) {
      if (b) await db.books.update(b.id, { distinctFrom: [...new Set([...(b.distinctFrom ?? []), ...ids.filter((id) => id !== b.id)])] })
    }
  })
}
