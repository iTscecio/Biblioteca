import { db } from './db'
import type { Book } from './types'
import { bookDetails } from '../lib/genre'
import { isClubCode } from '../lib/isbn'
import { lookupIsbn } from '../lib/isbnLookup'
import { normalizeText } from '../lib/text'

type Field = 'isbn' | 'clubCode' | 'publisher' | 'year' | 'pages' | 'genre'
export type Addition = Partial<Pick<Book, Field>>
export type Completion = {
  add: Addition
  /** Il catalogo dice che questo codice è di un altro libro. */
  other?: { title: string; author: string }
  /** Un altro libro della libreria ha già questo codice. */
  takenBy?: string
  /** Il codice non è nei cataloghi: si può salvare solo quello. */
  unknown?: boolean
}

/** Manca qualcosa che il codice potrebbe aggiungere? */
export const canComplete = (b: Book) => (!b.isbn && !b.clubCode) || !b.genre || (!b.clubCode && (!b.publisher || !b.year || !b.pages))

const surname = (a: string) => normalizeText(a).split(' ').pop() ?? ''

function sameBook(a: { title: string; author: string }, b: { title: string; author: string }): boolean {
  const [x, y] = [normalizeText(a.title), normalizeText(b.title)]
  return (x.includes(y) || y.includes(x)) && (surname(a.author) === surname(b.author) || normalizeText(a.author).includes(surname(b.author)) || x === y)
}

/** Cerca cosa manca al libro, partendo dal codice. Restituisce null se i cataloghi non rispondono. */
export async function findCompletion(book: Book, code: string): Promise<Completion | null> {
  const club = isClubCode(code)
  const taken = await db.books.filter((b) => b.id !== book.id && (b.isbn === code || b.clubCode === code)).first()
  if (taken) return { add: {}, takenBy: taken.title }
  if (club) return { add: onlyMissing(book, { clubCode: code, genre: book.genre ? undefined : (await bookDetails(book)).genre }) }
  const r = await lookupIsbn(code)
  if (r.status === 'offline') return null
  if (r.status === 'none') return { add: onlyMissing(book, { isbn: code }), unknown: true }
  const d = await bookDetails(r.book)
  return {
    add: onlyMissing(book, { isbn: code, publisher: r.book.publisher, year: r.book.year, ...d }),
    other: sameBook(book, r.book) ? undefined : { title: r.book.title, author: r.book.author },
  }
}

/** Solo i dati che il libro non ha: quello che c'è non si tocca mai. */
function onlyMissing(book: Book, add: Addition): Addition {
  return Object.fromEntries(Object.entries(add).filter(([k, v]) => v && !book[k as Field])) as Addition
}

export async function applyCompletion(id: string, add: Addition): Promise<void> {
  await db.transaction('rw', db.books, async () => {
    const book = await db.books.get(id)
    if (book) await db.books.put({ ...book, ...onlyMissing(book, add), sample: undefined, updatedAt: Date.now() })
  })
}
