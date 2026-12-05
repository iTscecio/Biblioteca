import type { Book, ReadingStatus, Room, Unit } from '../db/types'
import { cleanIsbn } from './isbn'
import { normalizeText } from './text'

/** Fasce d'età dei gettoni: un libro corrisponde se il suo intervallo si sovrappone. */
export const AGE_FILTERS = [
  { id: '0-3', label: '0–3', min: 0, max: 3 },
  { id: '4-6', label: '4–6', min: 4, max: 6 },
  { id: '7-9', label: '7–9', min: 7, max: 9 },
  { id: '10-14', label: '10–14', min: 10, max: 14 },
  { id: '15+', label: '15+', min: 15, max: 99 },
  { id: 'adulti', label: 'Adulti', min: 18, max: 99 },
] as const
export type AgeFilterId = (typeof AGE_FILTERS)[number]['id']

/** Posizione: una stanza, oppure i libri senza posizione. */
export type PlaceFilter = { roomId: string } | { unplaced: true }

export interface SearchFilters {
  genre?: string
  age?: AgeFilterId
  status?: ReadingStatus
  publisher?: string
  place?: PlaceFilter
}

export interface SearchResult {
  book: Book
  /** 3 = trovato nei campi principali, 2 = nelle note, 1 = con un errore di battitura tollerato, 0 = solo filtri */
  score: number
  /** Pezzo di nota con la parola trovata, diviso in prima / parola / dopo. */
  note?: [string, string, string]
}

export interface SearchOutcome {
  results: SearchResult[]
  /** Parola corretta quando la ricerca ha tollerato un errore («Calvno» → «Calvino»). */
  correctedTo?: string
}

export function hasActiveFilters(f: SearchFilters): boolean {
  return !!(f.genre || f.age || f.status || f.publisher || f.place)
}

/** Distanza di modifica (Levenshtein) con uscita anticipata oltre `limit`. */
export function editDistance(a: string, b: string, limit = 2): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let rowMin = i
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      cur.push(v)
      if (v < rowMin) rowMin = v
    }
    if (rowMin > limit) return limit + 1
    prev = cur
  }
  return prev[b.length]
}

/** Quanti errori si tollerano in una parola: nessuno sotto le 4 lettere, 1 fino a 6, poi 2. */
function tolerance(word: string): number {
  if (word.length < 4) return 0
  return word.length <= 6 ? 1 : 2
}

function matchesFilters(b: Book, f: SearchFilters, unitRoom: Map<string, string>): boolean {
  if (f.genre && normalizeText(b.genre ?? '') !== normalizeText(f.genre)) return false
  if (f.status && b.readingStatus !== f.status) return false
  if (f.publisher && normalizeText(b.publisher ?? '') !== normalizeText(f.publisher)) return false
  if (f.age) {
    const a = AGE_FILTERS.find((x) => x.id === f.age)
    if (!a) return false
    if (b.ageMin == null && b.ageMax == null) return false
    const min = b.ageMin ?? 0
    const max = b.ageMax ?? 99
    if (min > a.max || max < a.min) return false
  }
  if (f.place) {
    const room = b.unitId ? unitRoom.get(b.unitId) : undefined
    if ('unplaced' in f.place) {
      if (room) return false
    } else if (room !== f.place.roomId) return false
  }
  return true
}

function noteSnippet(note: string, nq: string): [string, string, string] | undefined {
  // Si cerca la parola nel testo «normalizzato» e si riporta la posizione sul testo originale
  // (la normalizzazione toglie solo accenti e punteggiatura, quindi lettere e spazi restano allineati).
  const plain = note.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const i = plain.indexOf(nq)
  if (i < 0) return undefined
  const start = Math.max(0, i - 24)
  const end = Math.min(note.length, i + nq.length + 32)
  return [(start > 0 ? '…' : '') + note.slice(start, i), note.slice(i, i + nq.length), note.slice(i + nq.length, end) + (end < note.length ? '…' : '')]
}

/**
 * Cerca nei libri: titolo, autore, editore, genere, ISBN e note (IMPR-009),
 * senza badare a maiuscole e accenti, tollerando piccoli errori (IMPR-010).
 * Tutto in locale: funziona anche offline.
 */
export function searchBooks(books: Book[], query: string, filters: SearchFilters, units: Unit[] = [], _rooms: Room[] = []): SearchOutcome {
  const unitRoom = new Map(units.map((u) => [u.id, u.roomId]))
  const nq = normalizeText(query)
  const isbnQ = cleanIsbn(query)
  const terms = nq.split(' ').filter(Boolean)
  const results: SearchResult[] = []
  let correctedTo: string | undefined

  for (const b of books) {
    if (!matchesFilters(b, filters, unitRoom)) continue
    if (!nq) {
      results.push({ book: b, score: 0 })
      continue
    }
    const main = normalizeText([b.title, b.author, b.publisher, b.genre].filter(Boolean).join(' '))
    // 1. Tutte le parole nei campi principali (o ISBN).
    if (terms.every((t) => main.includes(t)) || (isbnQ.length >= 4 && b.isbn?.includes(isbnQ))) {
      results.push({ book: b, score: 3 })
      continue
    }
    // 2. Nelle note.
    if (b.notes && normalizeText(b.notes).includes(nq)) {
      results.push({ book: b, score: 2, note: noteSnippet(b.notes, nq) })
      continue
    }
    // 3. Con errori di battitura: ogni parola cercata è vicina a una parola del libro.
    const words = main.split(' ')
    let fixed: string | undefined
    const ok = terms.every((t) => {
      if (main.includes(t)) return true
      const tol = tolerance(t)
      if (!tol) return false
      const hit = words.find((w) => editDistance(w, t, tol) <= tol || (w.length > t.length && editDistance(w.slice(0, t.length), t, tol) <= tol && t.length >= 5))
      if (hit && !fixed) fixed = hit
      return !!hit
    })
    if (ok) {
      results.push({ book: b, score: 1 })
      if (fixed && !correctedTo) correctedTo = fixed
    }
  }

  results.sort((x, y) => y.score - x.score || x.book.title.localeCompare(y.book.title, 'it'))
  // Se ci sono risultati esatti, la correzione non va segnalata.
  if (results.some((r) => r.score >= 2)) correctedTo = results.some((r) => r.score === 1) ? correctedTo : undefined
  return { results, correctedTo: correctedTo ? capitalize(correctedTo) : undefined }
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** Descrizione breve di una combinazione: «Ragazzi · 10–14 anni · Da leggere». */
export function describeFilters(query: string, f: SearchFilters, rooms: Room[], statusLabels: Record<string, string>): string {
  const parts: string[] = []
  if (query.trim()) parts.push(`«${query.trim()}»`)
  if (f.genre) parts.push(f.genre)
  if (f.age) {
    const a = AGE_FILTERS.find((x) => x.id === f.age)
    if (a) parts.push(a.id === 'adulti' ? 'Adulti' : `${a.label} anni`)
  }
  if (f.status) parts.push(statusLabels[f.status])
  if (f.publisher) parts.push(f.publisher)
  if (f.place) parts.push('unplaced' in f.place ? 'Senza posizione' : (rooms.find((r) => r.id === (f.place as { roomId: string }).roomId)?.name ?? 'Stanza'))
  return parts.join(' · ')
}
