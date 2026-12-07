import { db } from './db'
import { addBook, addCopy, findDuplicates } from './books'
import type { Book } from './types'
import type { Position } from '../components/PositionPicker'
import { bookDetails } from '../lib/genre'
import { isClubCode } from '../lib/isbn'
import { lookupIsbn } from '../lib/isbnLookup'
import { AGE_PRESETS } from '../lib/presets'

/** Un libro letto dal codice a barre, in attesa di essere salvato. */
export type ScanItem = {
  /** Il codice letto: un ISBN oppure, per i libri dei club, il loro codice interno. */
  isbn: string
  status: 'wait' | 'ok' | 'dup' | 'none' | 'offline' | 'club'
  title: string
  author: string
  publisher?: string
  year?: number
  sbnId?: string
  novel?: boolean
  /** Dal catalogo. */
  genre?: string
  pages?: number
  /** Genere e pagine già cercati. */
  detailed?: boolean
  /** Scelti a mano per questo libro ('' = nessuno): vincono su quelli scelti per tutti. */
  ownGenre?: string
  ownAge?: string
  dupOfId?: string
  /** Ripiano scelto quando il libro è stato letto (IMPR-029). */
  pos?: Position
  selected: boolean
}

/** Genere ed età scelti per tutti i libri spuntati (vuoto = genere dal catalogo, nessuna età). */
export type Bulk = { genre: string; age: string }
export const NO_BULK: Bulk = { genre: '', age: '' }

export const isClub = (i: ScanItem) => isClubCode(i.isbn)
export const newScan = (isbn: string, pos?: Position): ScanItem => ({ isbn, status: 'wait', title: '', author: '', selected: false, pos })
export const scanReady = (i: ScanItem) => i.status !== 'wait' && !!i.title.trim() && !!i.author.trim()
export const genreOf = (i: ScanItem, b: Bulk) => i.ownGenre ?? ((i.selected && b.genre) || i.genre || '')
export const ageOf = (i: ScanItem, b: Bulk) => i.ownAge ?? (i.selected ? b.age : '')

/** Doppioni: per codice (ISBN o codice del club) e per titolo + autore. */
async function duplicatesOf(i: ScanItem): Promise<Book[]> {
  if (!isClub(i)) return findDuplicates({ title: i.title, author: i.author, isbn: i.isbn })
  const byCode = await db.books.filter((b) => b.clubCode === i.isbn).toArray()
  return byCode.length ? byCode : findDuplicates({ title: i.title, author: i.author })
}

/** Cerca il libro: prima nella propria libreria (funziona anche senza internet), poi nei cataloghi. */
export async function resolveScan(item: ScanItem): Promise<ScanItem> {
  const [own] = await duplicatesOf(item)
  if (own) return { ...item, status: 'dup', title: own.title, author: own.author, dupOfId: own.id, selected: false }
  // I libri dei club non sono nei cataloghi: il titolo si trova dalla copertina.
  if (isClub(item)) return { ...item, status: 'club' }
  const r = await lookupIsbn(item.isbn)
  if (r.status !== 'ok') return { ...item, status: r.status }
  return withDuplicate({ ...item, ...r.book })
}

/** Dopo aver scritto o trovato titolo e autore: ce l'ho già? */
export async function withDuplicate(item: ScanItem): Promise<ScanItem> {
  const [dup] = await duplicatesOf(item)
  if (!dup) return { ...item, status: 'ok', dupOfId: undefined, selected: true }
  // Il libro c'era già (per esempio dalla foto): gli si lega il codice del club, così la prossima volta si riconosce.
  if (isClub(item) && !dup.clubCode) await db.books.update(dup.id, { clubCode: item.isbn, updatedAt: Date.now() })
  return { ...item, status: 'dup', dupOfId: dup.id, selected: false }
}

/** Genere e pagine, cercati dopo il titolo per non far aspettare. */
export async function scanDetails(i: ScanItem): Promise<Pick<ScanItem, 'genre' | 'pages' | 'detailed'>> {
  const d = await bookDetails(i)
  return { ...d, detailed: true }
}

export async function saveScans(items: ScanItem[], bulk: Bulk = NO_BULK): Promise<{ added: string[]; copies: number }> {
  const added: string[] = []
  let copies = 0
  for (const i of items) {
    if (!i.selected || !scanReady(i)) continue
    // Un libro che c'è già (anche appena salvato) diventa una copia in più, mai un doppione.
    const [dup] = await duplicatesOf(i)
    if (dup) {
      await addCopy(dup.id)
      copies++
      continue
    }
    const age = AGE_PRESETS.find((a) => a.label === ageOf(i, bulk))
    const code = isClub(i) ? { clubCode: i.isbn } : { isbn: i.isbn }
    added.push(
      await addBook({ title: i.title, author: i.author, ...code, publisher: i.publisher, year: i.year, pages: i.pages, genre: genreOf(i, bulk), ageMin: age?.min, ageMax: age?.max, unitId: i.pos?.unitId, cell: i.pos?.cell }),
    )
  }
  return { added, copies }
}
