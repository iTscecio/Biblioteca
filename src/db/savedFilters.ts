import { db, newId } from './db'
import type { SearchFilters } from '../lib/search'

export async function saveFilter(name: string, query: string, filters: SearchFilters): Promise<string> {
  const id = newId()
  await db.savedFilters.add({ id, name: name.trim() || 'Filtro salvato', query: query.trim(), filters: JSON.parse(JSON.stringify(filters)), createdAt: Date.now() })
  return id
}

export async function renameFilter(id: string, name: string): Promise<void> {
  if (name.trim()) await db.savedFilters.update(id, { name: name.trim() })
}

export async function deleteFilter(id: string): Promise<void> {
  await db.savedFilters.delete(id)
}
