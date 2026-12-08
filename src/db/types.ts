/** Stato di lettura di un libro. */
export type ReadingStatus = 'da-leggere' | 'in-lettura' | 'letto'

export const READING_LABELS: Record<ReadingStatus, string> = {
  'da-leggere': 'Da leggere',
  'in-lettura': 'In lettura',
  letto: 'Letto',
}

/** Un libro della libreria. Ogni libro è un elemento indipendente con un id univoco. */
export interface Book {
  id: string
  title: string
  author: string
  publisher?: string
  genre?: string
  /** ISBN normalizzato a 13 cifre quando possibile, altrimenti come scritto. */
  isbn?: string
  /** Codice a barre interno dei libri dei club, che non hanno l'ISBN. */
  clubCode?: string
  year?: number
  pages?: number
  /** Fascia d'età consigliata: età minima e massima (massima vuota = senza limite). */
  ageMin?: number
  ageMax?: number
  readingStatus?: ReadingStatus
  /** Posizione: mobile, vano (es. "B2", vuoto per le mensole) e posto da sinistra. */
  unitId?: string
  cell?: string
  slot?: number
  notes?: string
  coverId?: string
  /** Numero di copie possedute (almeno 1). */
  copies: number
  /** Libri uguali che l'utente ha confermato come copie vere: il controllo doppioni non li propone più (IMPR-023). */
  distinctFrom?: string[]
  /** Libro di esempio, rimovibile con un tocco. */
  sample?: boolean
  createdAt: number
  updatedAt: number
}

export type BookInput = Omit<Book, 'id' | 'createdAt' | 'updatedAt' | 'copies'> & { copies?: number }

export interface Room {
  id: string
  name: string
  order: number
}

/** Tipo di mobile: libreria con ante, libreria aperta, mensola a muro. */
export type UnitKind = 'ante' | 'aperta' | 'mensola'

export const UNIT_KIND_LABELS: Record<UnitKind, string> = {
  ante: 'Libreria con ante',
  aperta: 'Libreria aperta',
  mensola: 'Mensola a muro',
}

export interface Unit {
  id: string
  roomId: string
  name: string
  kind: UnitKind
  /** Colonne e ripiani: i vani sono la griglia colonne × ripiani. Per le mensole 1 × 1. */
  cols: number
  rows: number
  order: number
}

export interface Cover {
  id: string
  blob: Blob
  createdAt: number
}

/** Combinazione di ricerca e filtri salvata con un nome (IMPR-008). */
export interface SavedFilter {
  id: string
  name: string
  query: string
  filters: import('../lib/search').SearchFilters
  createdAt: number
}

export interface Meta {
  key: string
  value: unknown
}

export const MAX_COLS = 6
export const MAX_ROWS = 10
