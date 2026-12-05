import type { Book, Room, Unit } from '../db/types'
import { parseCell } from './text'

export const SORTS = ['recenti', 'titolo', 'autore', 'anno', 'posizione'] as const
export type SortKey = (typeof SORTS)[number]

export const SORT_LABELS: Record<SortKey, string> = {
  recenti: 'Ultimi inseriti',
  titolo: 'Titolo A–Z',
  autore: 'Autore A–Z',
  anno: 'Anno',
  posizione: 'Posizione',
}

const collator = new Intl.Collator('it', { sensitivity: 'base', numeric: true })

/** Ordina per cognome quando possibile: «Italo Calvino» → «Calvino Italo». */
export function authorKey(author: string): string {
  const parts = author.trim().split(/\s+/)
  if (parts.length < 2) return author
  return `${parts[parts.length - 1]} ${parts.slice(0, -1).join(' ')}`
}

/** Chiave numerica di posizione: stanza, mobile, ripiano, colonna, posto. Senza posizione in fondo. */
export function positionKey(book: Book, units: Unit[], rooms: Room[]): number[] {
  const unit = units.find((u) => u.id === book.unitId)
  if (!unit) return [Number.MAX_SAFE_INTEGER]
  const room = rooms.find((r) => r.id === unit.roomId)
  const cell = book.cell ? parseCell(book.cell) : null
  return [room?.order ?? 999, unit.order, cell?.row ?? 0, cell?.col ?? 0, book.slot ?? 999]
}

function compareKeys(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0)
    if (d !== 0) return d
  }
  return 0
}

export function sortBooks(books: Book[], sort: SortKey, units: Unit[] = [], rooms: Room[] = []): Book[] {
  const byTitle = (x: Book, y: Book) => collator.compare(x.title, y.title)
  const list = [...books]
  switch (sort) {
    case 'recenti':
      return list.sort((x, y) => y.createdAt - x.createdAt)
    case 'titolo':
      return list.sort(byTitle)
    case 'autore':
      return list.sort((x, y) => collator.compare(authorKey(x.author), authorKey(y.author)) || byTitle(x, y))
    case 'anno':
      // Senza anno in fondo.
      return list.sort((x, y) => (x.year ?? 99999) - (y.year ?? 99999) || byTitle(x, y))
    case 'posizione':
      return list.sort((x, y) => compareKeys(positionKey(x, units, rooms), positionKey(y, units, rooms)) || byTitle(x, y))
  }
}
