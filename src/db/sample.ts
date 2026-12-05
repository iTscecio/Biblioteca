import { db, newId } from './db'
import type { Book, ReadingStatus } from './types'
import { addRoom, addUnit } from './structure'

const SEEDED = 'seeded-v1'

type SampleBook = [title: string, author: string, publisher: string, year: number, genre: string, ageMin: number | undefined, ageMax: number | undefined, status: ReadingStatus | undefined, where: 'lib' | 'm1' | 'm2', cell?: string]

const SAMPLE_BOOKS: SampleBook[] = [
  ['Il nome della rosa', 'Umberto Eco', 'Bompiani', 1980, 'Narrativa', 18, undefined, 'letto', 'lib', 'A1'],
  ['Le città invisibili', 'Italo Calvino', 'Einaudi', 1972, 'Narrativa', 18, undefined, 'letto', 'lib', 'A1'],
  ['Il Gattopardo', 'Giuseppe Tomasi di Lampedusa', 'Feltrinelli', 1958, 'Classici', 18, undefined, 'da-leggere', 'lib', 'B1'],
  ['La storia infinita', 'Michael Ende', 'Longanesi', 1979, 'Fantasy', 10, 14, 'in-lettura', 'lib', 'A2'],
  ['Il piccolo principe', 'Antoine de Saint-Exupéry', 'Bompiani', 1943, 'Classici', 7, undefined, 'letto', 'lib', 'B2'],
  ['Matilde', 'Roald Dahl', 'Salani', 1988, 'Ragazzi', 7, 10, 'letto', 'lib', 'B2'],
  ['Sapiens', 'Yuval Noah Harari', 'Bompiani', 2011, 'Saggistica', 15, undefined, 'da-leggere', 'm1'],
  ['Lezioni americane', 'Italo Calvino', 'Garzanti', 1988, 'Saggistica', 18, undefined, undefined, 'm2'],
]

/** Al primo avvio crea una struttura di partenza e alcuni libri di esempio. */
export async function ensureFirstRun(): Promise<boolean> {
  const done = await db.meta.get(SEEDED)
  if (done) return false
  await db.meta.put({ key: SEEDED, value: Date.now() })
  // Se l'utente ha già dati (per esempio da un backup) non si tocca nulla.
  if ((await db.books.count()) > 0 || (await db.rooms.count()) > 0) return false

  const roomId = await addRoom('Soggiorno')
  const lib = await addUnit({ roomId, name: 'Libreria a due ante', kind: 'ante', cols: 2, rows: 3 })
  const m1 = await addUnit({ roomId, name: 'Mensola sopra la scrivania', kind: 'mensola' })
  const m2 = await addUnit({ roomId, name: 'Mensola del corridoio', kind: 'mensola' })
  const ids = { lib, m1, m2 }
  const now = Date.now()
  const books: Book[] = SAMPLE_BOOKS.map(([title, author, publisher, year, genre, ageMin, ageMax, readingStatus, where, cell], i) => ({
    id: newId(),
    title,
    author,
    publisher,
    year,
    genre,
    ageMin,
    ageMax,
    readingStatus,
    unitId: ids[where],
    cell,
    copies: 1,
    sample: true,
    createdAt: now - (SAMPLE_BOOKS.length - i) * 60_000,
    updatedAt: now,
  }))
  await db.books.bulkAdd(books)
  return true
}

export async function countSamples(): Promise<number> {
  return db.books.filter((b) => b.sample === true).count()
}

/** Toglie solo i libri di esempio; stanze e mobili restano (sono dell'utente). */
export async function removeSamples(): Promise<number> {
  const samples = await db.books.filter((b) => b.sample === true).toArray()
  await db.books.bulkDelete(samples.map((b) => b.id))
  return samples.length
}
