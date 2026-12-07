import { db, newId } from './db'
import type { Book, BookInput, Room, Unit } from './types'
import { normalizeIsbn } from '../lib/isbn'
import { normalizeText, cellName } from '../lib/text'

export type BookErrors = Partial<Record<'title' | 'author' | 'year' | 'pages' | 'age' | 'isbn', string>>

const trimOrUndef = (s?: string) => {
  const t = s?.trim()
  return t ? t : undefined
}

/** Pulisce i dati del modulo: spazi, campi vuoti, ISBN normalizzato. */
export function cleanInput(input: BookInput): BookInput {
  const isbn = trimOrUndef(input.isbn)
  return {
    ...input,
    title: input.title.trim(),
    author: input.author.trim(),
    publisher: trimOrUndef(input.publisher),
    genre: trimOrUndef(input.genre),
    notes: trimOrUndef(input.notes),
    isbn: isbn ? normalizeIsbn(isbn).value : undefined,
    cell: input.unitId ? input.cell : undefined,
    slot: input.unitId ? input.slot : undefined,
  }
}

/** Controlla il modulo. Errori bloccanti in `errors`, avvisi (ISBN dal controllo che non torna) in `warnings`. */
export function validateBook(input: BookInput): { errors: BookErrors; warnings: BookErrors } {
  const errors: BookErrors = {}
  const warnings: BookErrors = {}
  if (!input.title.trim()) errors.title = 'Scrivi il titolo'
  if (!input.author.trim()) errors.author = 'Scrivi l’autore'
  const thisYear = new Date().getFullYear()
  if (input.year != null && (!Number.isInteger(input.year) || input.year < 1000 || input.year > thisYear + 1)) {
    errors.year = `Un anno tra 1000 e ${thisYear + 1}`
  }
  if (input.pages != null && (!Number.isInteger(input.pages) || input.pages < 1 || input.pages > 20000)) {
    errors.pages = 'Un numero di pagine valido'
  }
  if (input.ageMin != null && input.ageMax != null && input.ageMin > input.ageMax) {
    errors.age = 'L’età minima supera la massima'
  }
  if (input.isbn?.trim() && !normalizeIsbn(input.isbn).valid) {
    warnings.isbn = 'Questo ISBN non sembra corretto: controlla le cifre'
  }
  return { errors, warnings }
}

export async function addBook(input: BookInput): Promise<string> {
  const now = Date.now()
  const clean = cleanInput(input)
  const book: Book = { ...clean, copies: Math.max(1, clean.copies ?? 1), id: newId(), createdAt: now, updatedAt: now }
  await db.books.add(book)
  return book.id
}

export async function updateBook(id: string, input: BookInput): Promise<void> {
  const clean = cleanInput(input)
  const prev = await db.books.get(id)
  if (!prev) throw new Error('Libro non trovato')
  // Copertina sostituita o tolta: si cancella la vecchia immagine.
  if (prev.coverId && prev.coverId !== clean.coverId) await db.covers.delete(prev.coverId)
  // Un libro di esempio modificato a mano diventa un libro vero.
  await db.books.put({ ...prev, ...clean, id, sample: undefined, copies: Math.max(1, clean.copies ?? prev.copies), updatedAt: Date.now() })
}

export async function deleteBook(id: string): Promise<void> {
  await db.transaction('rw', db.books, db.covers, async () => {
    const book = await db.books.get(id)
    if (book?.coverId) await db.covers.delete(book.coverId)
    await db.books.delete(id)
  })
}

/** Cambia gli stessi dati a più libri insieme. Come per le modifiche singole, un libro di esempio diventa vero. */
export async function updateBooks(ids: string[], patch: Partial<Pick<Book, 'genre' | 'ageMin' | 'ageMax' | 'readingStatus' | 'unitId' | 'cell' | 'slot'>>): Promise<void> {
  await db.transaction('rw', db.books, async () => {
    for (const b of await db.books.bulkGet(ids)) if (b) await db.books.put({ ...b, ...patch, sample: undefined, updatedAt: Date.now() })
  })
}

export async function deleteBooks(ids: string[]): Promise<void> {
  await db.transaction('rw', db.books, db.covers, async () => {
    const covers = (await db.books.bulkGet(ids)).map((b) => b?.coverId).filter((c): c is string => !!c)
    await db.covers.bulkDelete(covers)
    await db.books.bulkDelete(ids)
  })
}

export async function addCopy(id: string): Promise<void> {
  const book = await db.books.get(id)
  if (!book) return
  await db.books.update(id, { copies: book.copies + 1, updatedAt: Date.now() })
}

export async function setCopies(id: string, copies: number): Promise<void> {
  await db.books.update(id, { copies: Math.max(1, Math.round(copies)), updatedAt: Date.now() })
}

/**
 * Cerca i possibili doppioni: prima per ISBN, poi per titolo + autore
 * (senza badare a maiuscole, accenti e punteggiatura).
 */
export async function findDuplicates(input: BookInput, excludeId?: string): Promise<Book[]> {
  const clean = cleanInput(input)
  const found = new Map<string, Book>()
  if (clean.isbn) {
    for (const b of await db.books.where('isbn').equals(clean.isbn).toArray()) found.set(b.id, b)
  }
  const t = normalizeText(clean.title)
  const a = normalizeText(clean.author)
  if (t && a) {
    const same = await db.books.filter((b) => normalizeText(b.title) === t && normalizeText(b.author) === a).toArray()
    for (const b of same) found.set(b.id, b)
  }
  if (excludeId) found.delete(excludeId)
  return [...found.values()]
}

export async function saveCover(blob: Blob): Promise<string> {
  const id = newId()
  await db.covers.add({ id, blob, createdAt: Date.now() })
  return id
}

export async function deleteCover(id: string): Promise<void> {
  await db.covers.delete(id)
}

/** "Soggiorno · Libreria a due ante · B2 · 3° da sinistra", oppure undefined se senza posizione. */
export function locationLabel(
  book: Pick<Book, 'unitId' | 'cell' | 'slot'>,
  units: Unit[] | undefined,
  rooms: Room[] | undefined,
  { withRoom = true, withSlot = true } = {},
): string | undefined {
  if (!book.unitId) return undefined
  const unit = units?.find((u) => u.id === book.unitId)
  if (!unit) return undefined
  const room = rooms?.find((r) => r.id === unit.roomId)
  const parts: string[] = []
  if (withRoom && room) parts.push(room.name)
  parts.push(unit.name)
  if (book.cell && unit.kind !== 'mensola') parts.push(`vano ${book.cell}`)
  if (withSlot && book.slot) parts.push(`${book.slot}° da sinistra`)
  return parts.join(' · ')
}

export function unitCells(unit: Pick<Unit, 'cols' | 'rows' | 'kind'>): string[] {
  if (unit.kind === 'mensola') return []
  const cells: string[] = []
  for (let r = 1; r <= unit.rows; r++) for (let c = 0; c < unit.cols; c++) cells.push(cellName(c, r))
  return cells
}
