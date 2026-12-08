import { db } from './db'
import type { Book, Cover, Room, SavedFilter, Unit } from './types'
import { upgradeFilters } from '../lib/search'
import { normalizeText } from '../lib/text'
import { getJsonPref, setJsonPref } from '../lib/prefs'

/** Backup: un file JSON con libri, copertine, stanze, mobili e filtri salvati. */
type CoverData = { id: string; createdAt: number; type: string; data: string }
export type Backup = { app: 'biblioteca'; version: 1; createdAt: number; books: Book[]; rooms: Room[]; units: Unit[]; savedFilters: SavedFilter[]; covers: CoverData[] }

export class BackupError extends Error {}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

function fromBase64(c: CoverData): Cover {
  const bin = atob(c.data)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return { id: c.id, createdAt: c.createdAt, blob: new Blob([bytes], { type: c.type }) }
}

export async function createBackup(now = Date.now()): Promise<File> {
  const [books, rooms, units, savedFilters, ids] = await Promise.all([db.books.toArray(), db.rooms.toArray(), db.units.toArray(), db.savedFilters.toArray(), db.covers.toCollection().primaryKeys()])
  const head = JSON.stringify({ app: 'biblioteca', version: 1, createdAt: now, books, rooms, units, savedFilters })
  // Le copertine una alla volta: con centinaia di foto la memoria del telefono non basterebbe per tutte insieme.
  const parts: BlobPart[] = [head.slice(0, -1), ',"covers":[']
  let first = true
  for (const id of ids) {
    const c = await db.covers.get(id)
    if (!c) continue
    const data: CoverData = { id: c.id, createdAt: c.createdAt, type: c.blob.type || 'image/jpeg', data: await toBase64(c.blob) }
    parts.push(new Blob([(first ? '' : ',') + JSON.stringify(data)]))
    first = false
  }
  parts.push(']}')
  const d = new Date(now)
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return new File(parts, `Biblioteca backup ${day}.json`, { type: 'application/json' })
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown): v is string => typeof v === 'string' && v.length > 0
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Legge il file e controlla che sia davvero un backup intero, prima di toccare qualsiasi dato. */
export function parseBackup(text: string): Backup {
  let j: unknown
  try {
    j = JSON.parse(text)
  } catch {
    throw new BackupError('Questo file non è un backup di Biblioteca, oppure è rovinato.')
  }
  if (!isObj(j) || j.app !== 'biblioteca') throw new BackupError('Questo file non è un backup di Biblioteca.')
  if (j.version !== 1) throw new BackupError('Questo backup viene da una versione più nuova. Aggiorna l’app e riprova.')
  const list = (k: string, ok: (o: Record<string, unknown>) => boolean) => {
    const a = j[k]
    if (!Array.isArray(a) || !a.every((o) => isObj(o) && str(o.id) && ok(o))) throw new BackupError('Il backup è rovinato: non ho cambiato niente.')
    return a
  }
  return {
    app: 'biblioteca',
    version: 1,
    createdAt: num(j.createdAt) ? j.createdAt : 0,
    books: list('books', (b) => str(b.title) && str(b.author) && num(b.createdAt) && num(b.copies)) as Book[],
    rooms: list('rooms', (r) => str(r.name) && num(r.order)) as Room[],
    units: list('units', (u) => str(u.name) && str(u.roomId) && str(u.kind) && num(u.cols) && num(u.rows) && num(u.order)) as Unit[],
    savedFilters: list('savedFilters', (f) => str(f.name) && num(f.createdAt) && isObj(f.filters)) as SavedFilter[],
    covers: list('covers', (c) => typeof c.data === 'string' && typeof c.type === 'string') as CoverData[],
  }
}

const tables = [db.books, db.rooms, db.units, db.savedFilters, db.covers]

/** Torna esattamente com'era nel backup. Se qualcosa va storto non cambia niente. */
export async function replaceWithBackup(b: Backup): Promise<number> {
  const covers = b.covers.map(fromBase64)
  await db.transaction('rw', tables, async () => {
    for (const t of tables) await t.clear()
    await db.rooms.bulkAdd(b.rooms)
    await db.units.bulkAdd(b.units)
    await db.savedFilters.bulkAdd(b.savedFilters)
    await db.covers.bulkAdd(covers)
    await db.books.bulkAdd(b.books)
  })
  return b.books.length
}

const bookKey = (b: Book) => `${normalizeText(b.title)}|${normalizeText(b.author)}`

/** Aggiunge solo i libri che mancano (né doppioni né libri di esempio). Stanze e mobili uguali si riusano. */
export async function mergeBackup(b: Backup): Promise<number> {
  const covers = new Map(b.covers.map((c) => [c.id, fromBase64(c)]))
  return db.transaction('rw', tables, async () => {
    const [books, rooms, units, filters] = await Promise.all([db.books.toArray(), db.rooms.toArray(), db.units.toArray(), db.savedFilters.toArray()])
    const roomId = new Map<string, string>()
    for (const r of b.rooms) {
      const same = rooms.find((x) => x.id === r.id) ?? rooms.find((x) => normalizeText(x.name) === normalizeText(r.name))
      if (!same) await db.rooms.add({ ...r, order: rooms.length + r.order })
      roomId.set(r.id, same?.id ?? r.id)
    }
    const unitId = new Map<string, string>()
    for (const u of b.units) {
      const room = roomId.get(u.roomId) ?? u.roomId
      const same = units.find((x) => x.id === u.id) ?? units.find((x) => x.roomId === room && x.kind === u.kind && x.cols === u.cols && x.rows === u.rows && normalizeText(x.name) === normalizeText(u.name))
      if (!same) await db.units.add({ ...u, roomId: room, order: units.length + u.order })
      unitId.set(u.id, same?.id ?? u.id)
    }
    for (const f of b.savedFilters) {
      if (filters.some((x) => x.id === f.id || x.name === f.name)) continue
      const old = upgradeFilters(f.filters)
      const place = old.place?.map((p) => ('roomId' in p ? { roomId: roomId.get(p.roomId) ?? p.roomId } : p))
      await db.savedFilters.add({ ...f, filters: upgradeFilters({ ...old, place }) })
    }
    const ids = new Set(books.map((x) => x.id))
    const isbns = new Set(books.map((x) => x.isbn).filter(Boolean))
    const keys = new Set(books.map(bookKey))
    let added = 0
    for (const x of b.books) {
      if (x.sample || ids.has(x.id) || (x.isbn && isbns.has(x.isbn)) || keys.has(bookKey(x))) continue
      const cover = x.coverId ? covers.get(x.coverId) : undefined
      if (cover) await db.covers.put(cover)
      await db.books.add({ ...x, unitId: x.unitId && unitId.get(x.unitId), coverId: cover?.id })
      added++
    }
    return added
  })
}

const LAST = 'backup.last'
export const markBackupDone = (now = Date.now()) => setJsonPref(LAST, now)

const DAY = 86_400_000
const SNOOZE = 'backup.rimandato'
export const snoozeBackup = (now = Date.now()) => setJsonPref(SNOOZE, now + 7 * DAY)

/** Promemoria (IMPR-020): se non si fa un backup da un mese. Chi non l'ha mai fatto, un mese dopo il primo libro vero. */
export function backupReminder(books: Book[], now = Date.now()): { never: boolean; added: number } | null {
  const own = books.filter((b) => !b.sample)
  if (!own.length || getJsonPref<number>(SNOOZE, 0) > now) return null
  const last = getJsonPref<number>(LAST, 0)
  if (now - (last || Math.min(...own.map((b) => b.createdAt))) < 30 * DAY) return null
  return { never: !last, added: own.filter((b) => b.createdAt > last).length }
}

export function lastBackupLabel(now = Date.now()): string {
  const t = getJsonPref<number>(LAST, 0)
  if (!t) return 'Mai fatto'
  const day = (x: number) => new Date(x).toDateString()
  if (day(t) === day(now)) return 'Oggi'
  if (day(t) === day(now - 86_400_000)) return 'Ieri'
  return new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })
}
