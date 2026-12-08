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

/**
 * Filtri scelti. Nello stesso gruppo basta una delle scelte («Gialli» o «Fantasy»),
 * tra gruppi diversi devono valere tutti (IMPR-032).
 */
export interface SearchFilters {
  genre?: string[]
  age?: AgeFilterId[]
  status?: ReadingStatus[]
  publisher?: string[]
  place?: PlaceFilter[]
}
export const FILTER_KEYS = ['genre', 'age', 'status', 'publisher', 'place'] as const
export type FilterKey = (typeof FILTER_KEYS)[number]

/** Prima della 0.7.3 ogni gruppo aveva una scelta sola, senza elenco: i filtri salvati e i backup vecchi valgono ancora. */
export function upgradeFilters(raw: unknown): SearchFilters {
  const old = (raw ?? {}) as Record<string, unknown>
  const out: Record<string, unknown[]> = {}
  for (const k of FILTER_KEYS) {
    const list = (Array.isArray(old[k]) ? (old[k] as unknown[]) : [old[k]]).filter(Boolean)
    if (list.length) out[k] = list
  }
  return out as SearchFilters
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
export const isChosen = (f: SearchFilters, key: FilterKey, value: unknown) => !!(f[key] as unknown[] | undefined)?.some((v) => same(v, value))

/** Aggiunge la scelta, oppure la toglie se c'era già. */
export function toggleFilter(f: SearchFilters, key: FilterKey, value: unknown): SearchFilters {
  const list = (f[key] ?? []) as unknown[]
  return upgradeFilters({ ...f, [key]: isChosen(f, key, value) ? list.filter((v) => !same(v, value)) : [...list, value] })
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

export const countFilters = (f: SearchFilters) => FILTER_KEYS.reduce((n, k) => n + (f[k]?.length ?? 0), 0)

export function hasActiveFilters(f: SearchFilters): boolean {
  return countFilters(f) > 0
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
  const text = (list: string[] | undefined, value?: string) => !list?.length || list.some((x) => normalizeText(x) === normalizeText(value ?? ''))
  if (!text(f.genre, b.genre) || !text(f.publisher, b.publisher)) return false
  if (f.status?.length && !(b.readingStatus && f.status.includes(b.readingStatus))) return false
  if (f.age?.length) {
    if (b.ageMin == null && b.ageMax == null) return false
    const min = b.ageMin ?? 0
    const max = b.ageMax ?? 99
    if (!AGE_FILTERS.some((a) => f.age!.includes(a.id) && min <= a.max && max >= a.min)) return false
  }
  if (f.place?.length) {
    const room = b.unitId ? unitRoom.get(b.unitId) : undefined
    if (!f.place.some((p) => ('unplaced' in p ? !room : room === p.roomId))) return false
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

/** Nome di una scelta, come si legge nei gettoni. */
export function filterLabel(key: FilterKey, value: unknown, rooms: Room[], statusLabels: Record<string, string>): string {
  if (key === 'age') {
    const a = AGE_FILTERS.find((x) => x.id === value)
    return !a ? '' : a.id === 'adulti' ? a.label : `${a.label} anni`
  }
  if (key === 'status') return statusLabels[value as string] ?? ''
  if (key === 'place') {
    const p = value as PlaceFilter
    return 'unplaced' in p ? 'Senza posizione' : (rooms.find((r) => r.id === p.roomId)?.name ?? 'Stanza')
  }
  return String(value)
}

/** Descrizione breve di una combinazione: «Ragazzi o Fantasy · 10–14 anni · Da leggere». */
export function describeFilters(query: string, f: SearchFilters, rooms: Room[], statusLabels: Record<string, string>): string {
  const groups = FILTER_KEYS.map((k) => (f[k] ?? []).map((v) => filterLabel(k, v, rooms, statusLabels)).join(' o '))
  return [query.trim() && `«${query.trim()}»`, ...groups].filter(Boolean).join(' · ')
}
