import type { Book, Room, Unit } from '../db/types'
import { AGE_PRESETS } from './presets'
import { normalizeText } from './text'

export type Count = { name: string; n: number }

/** Conta i valori uguali (senza badare a maiuscole e accenti), dal più presente. */
function countBy(values: (string | undefined)[]): Count[] {
  const found = new Map<string, Count>()
  for (const v of values) {
    const name = v?.trim()
    if (!name) continue
    const key = normalizeText(name) || name
    const c = found.get(key)
    if (c) c.n++
    else found.set(key, { name, n: 1 })
  }
  return [...found.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'it'))
}

/** La fascia di un libro è quella in cui si comincia a leggerlo. */
function ageIndex(b: Book): number {
  const age = b.ageMin ?? b.ageMax
  return age == null ? -1 : AGE_PRESETS.findLastIndex((p) => age >= (p.min ?? 0))
}

/** Statistiche del Profilo (IMPR-022). Un libro con più copie conta uno, come nella tessera. */
export function libraryStats(books: Book[], units: Unit[], rooms: Room[]) {
  const status = (s?: Book['readingStatus']) => books.filter((b) => b.readingStatus === s).length
  const genres = countBy(books.map((b) => b.genre))
  const ages = books.map(ageIndex)
  const inUnit = (u: Unit) => books.filter((b) => b.unitId === u.id).length
  const places = rooms
    .map((r) => {
      const list = units.filter((u) => u.roomId === r.id).map((u) => ({ id: u.id, name: u.name, n: inUnit(u) }))
      return { id: r.id, name: r.name, n: list.reduce((t, u) => t + u.n, 0), units: list }
    })
    .filter((r) => r.units.length)
  return {
    total: books.length,
    read: status('letto'),
    reading: status('in-lettura'),
    toRead: status('da-leggere'),
    unset: status(undefined),
    genres,
    noGenre: books.length - genres.reduce((t, g) => t + g.n, 0),
    authors: countBy(books.map((b) => b.author)),
    ages: AGE_PRESETS.map((p, i) => ({ name: p.label, n: ages.filter((a) => a === i).length })),
    noAge: ages.filter((a) => a < 0).length,
    places,
    unplaced: books.length - places.reduce((t, r) => t + r.n, 0),
  }
}
