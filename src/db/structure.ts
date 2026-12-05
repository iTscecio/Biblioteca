import { db, newId } from './db'
import type { Book, Unit, UnitKind } from './types'
import { MAX_COLS, MAX_ROWS } from './types'
import { parseCell } from '../lib/text'

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(v)))

/** Vero se il vano esiste ancora in un mobile con queste colonne e ripiani. */
export function cellFits(cell: string | undefined, cols: number, rows: number): boolean {
  if (!cell) return false
  const p = parseCell(cell)
  return !!p && p.col < cols && p.row >= 1 && p.row <= rows
}

/** Libri che resterebbero fuori se il mobile avesse queste misure o questo tipo. */
export async function booksOutside(unitId: string, next: Pick<Unit, 'cols' | 'rows' | 'kind'>): Promise<Book[]> {
  const books = await db.books.where('unitId').equals(unitId).toArray()
  if (next.kind === 'mensola') return []
  return books.filter((b) => b.cell && !cellFits(b.cell, next.cols, next.rows))
}

/** I libri passano in «Senza posizione»: non vengono mai cancellati. */
async function unassign(books: Book[]) {
  const now = Date.now()
  await Promise.all(books.map((b) => db.books.update(b.id, { unitId: undefined, cell: undefined, slot: undefined, updatedAt: now })))
}

export async function addRoom(name: string): Promise<string> {
  const id = newId()
  const order = (await db.rooms.count()) + 1
  await db.rooms.add({ id, name: name.trim() || 'Nuova stanza', order })
  return id
}

export async function renameRoom(id: string, name: string): Promise<void> {
  if (name.trim()) await db.rooms.update(id, { name: name.trim() })
}

/** Toglie la stanza e i suoi mobili; i libri passano in «Senza posizione». Restituisce quanti libri sono stati spostati. */
export async function deleteRoom(id: string): Promise<number> {
  return db.transaction('rw', db.rooms, db.units, db.books, async () => {
    const units = await db.units.where('roomId').equals(id).toArray()
    let moved = 0
    for (const u of units) {
      const books = await db.books.where('unitId').equals(u.id).toArray()
      moved += books.length
      await unassign(books)
      await db.units.delete(u.id)
    }
    await db.rooms.delete(id)
    return moved
  })
}

export async function addUnit(input: { roomId: string; name: string; kind: UnitKind; cols?: number; rows?: number }): Promise<string> {
  const id = newId()
  const order = (await db.units.where('roomId').equals(input.roomId).count()) + 1
  const isShelf = input.kind === 'mensola'
  await db.units.add({
    id,
    roomId: input.roomId,
    name: input.name.trim() || (isShelf ? 'Mensola' : 'Libreria'),
    kind: input.kind,
    cols: isShelf ? 1 : clamp(input.cols ?? 2, 1, MAX_COLS),
    rows: isShelf ? 1 : clamp(input.rows ?? 3, 1, MAX_ROWS),
    order,
  })
  return id
}

/**
 * Cambia nome, tipo o misure di un mobile. I libri dei vani che spariscono
 * passano in «Senza posizione». Restituisce quanti libri sono stati spostati.
 */
export async function updateUnit(id: string, patch: Partial<Pick<Unit, 'name' | 'kind' | 'cols' | 'rows' | 'roomId'>>): Promise<number> {
  return db.transaction('rw', db.units, db.books, async () => {
    const unit = await db.units.get(id)
    if (!unit) return 0
    const next: Unit = { ...unit, ...patch }
    if (patch.name != null) next.name = patch.name.trim() || unit.name
    if (next.kind === 'mensola') {
      next.cols = 1
      next.rows = 1
    } else {
      next.cols = clamp(next.cols, 1, MAX_COLS)
      next.rows = clamp(next.rows, 1, MAX_ROWS)
    }
    const all = await db.books.where('unitId').equals(id).toArray()
    let moved = 0
    if (next.kind === 'mensola') {
      // Su una mensola non ci sono vani: i libri restano, senza vano.
      await Promise.all(all.filter((b) => b.cell).map((b) => db.books.update(b.id, { cell: undefined })))
    } else {
      const outside = all.filter((b) => b.cell && !cellFits(b.cell, next.cols, next.rows))
      moved = outside.length
      await unassign(outside)
    }
    await db.units.put(next)
    return moved
  })
}

/** Toglie un mobile; i suoi libri passano in «Senza posizione». */
export async function deleteUnit(id: string): Promise<number> {
  return db.transaction('rw', db.units, db.books, async () => {
    const books = await db.books.where('unitId').equals(id).toArray()
    await unassign(books)
    await db.units.delete(id)
    return books.length
  })
}

export async function countBooksByUnit(): Promise<Record<string, number>> {
  const counts: Record<string, number> = {}
  await db.books.each((b) => {
    if (b.unitId) counts[b.unitId] = (counts[b.unitId] ?? 0) + 1
  })
  return counts
}
