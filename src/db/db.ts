import Dexie, { type EntityTable } from 'dexie'
import type { Book, Cover, Meta, Room, SavedFilter, Unit } from './types'

/** Database locale (IndexedDB) dell'app: i dati restano sull'iPhone. */
export class BibliotecaDB extends Dexie {
  books!: EntityTable<Book, 'id'>
  rooms!: EntityTable<Room, 'id'>
  units!: EntityTable<Unit, 'id'>
  covers!: EntityTable<Cover, 'id'>
  meta!: EntityTable<Meta, 'key'>
  savedFilters!: EntityTable<SavedFilter, 'id'>

  constructor(name = 'biblioteca') {
    super(name)
    this.version(1).stores({
      books: 'id, title, author, isbn, unitId, createdAt',
      rooms: 'id, order',
      units: 'id, roomId, order',
      covers: 'id',
      meta: 'key',
    })
    // 0.4.0: filtri salvati
    this.version(2).stores({
      savedFilters: 'id, createdAt',
    })
  }
}

export const db = new BibliotecaDB()

export const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
