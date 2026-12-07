import { isbn13to10 } from './isbn'
import { fetchSbn, type SbnBook } from './sbn'

export type IsbnBook = { title: string; author: string; publisher?: string; year?: number; sbnId?: string; novel?: boolean }
export type IsbnResult = { status: 'ok'; book: IsbnBook } | { status: 'none' } | { status: 'offline' }

/** Cerca un libro dal codice: prima le biblioteche italiane, poi Open Library. */
export async function lookupIsbn(isbn: string, signal?: AbortSignal): Promise<IsbnResult> {
  const first = await fetchSbn({ isbn }, signal)
  if (first?.length) return { status: 'ok', book: pick(first[0]) }
  // I libri usciti prima del 2007 sono spesso registrati con il vecchio codice a 10 cifre.
  const old = isbn13to10(isbn)
  const second = first && old ? await fetchSbn({ isbn: old }, signal) : first
  if (second?.length) return { status: 'ok', book: pick(second[0]) }
  const ol = await openLibrary(isbn, signal)
  if (ol) return { status: 'ok', book: ol }
  // «Non c'è» si dice solo se tutti e due i cataloghi hanno risposto.
  return { status: second === null || ol === null ? 'offline' : 'none' }
}

const pick = ({ fullTitle, author, publisher, year, id, novel }: SbnBook): IsbnBook => ({ title: fullTitle, author, publisher, year, sbnId: id, novel })

type Doc = { title?: string; author_name?: string[]; editions?: { docs?: { title?: string; publisher?: string[]; publish_date?: string[] }[] } }

/** undefined = non c'è, null = il catalogo non risponde. */
async function openLibrary(isbn: string, signal?: AbortSignal): Promise<IsbnBook | undefined | null> {
  try {
    const fields = 'title,author_name,editions,editions.title,editions.publisher,editions.publish_date'
    const res = await fetch(`https://openlibrary.org/search.json?limit=1&fields=${fields}&q=isbn:${isbn}`, { signal })
    if (!res.ok) return null
    const d = ((await res.json()) as { docs?: Doc[] }).docs?.[0]
    const ed = d?.editions?.docs?.[0]
    const title = (ed?.title ?? d?.title)?.replace(/[\s.,;:/]+$/, '')
    if (!title || !d?.author_name?.length) return undefined
    return { title, author: d.author_name[0], publisher: ed?.publisher?.[0], year: Number(/\d{4}/.exec(ed?.publish_date?.[0] ?? '')?.[0]) || undefined }
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    return null
  }
}
