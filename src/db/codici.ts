import { addBook, addCopy, findDuplicates } from './books'
import type { Position } from '../components/PositionPicker'
import { lookupIsbn } from '../lib/isbnLookup'

/** Un libro letto dal codice a barre, in attesa di essere salvato. */
export type ScanItem = {
  isbn: string
  status: 'wait' | 'ok' | 'dup' | 'none' | 'offline'
  title: string
  author: string
  publisher?: string
  year?: number
  dupOfId?: string
  selected: boolean
}

export const newScan = (isbn: string): ScanItem => ({ isbn, status: 'wait', title: '', author: '', selected: false })
export const scanReady = (i: ScanItem) => i.status !== 'wait' && !!i.title.trim() && !!i.author.trim()

/** Cerca il libro: prima nella propria libreria (funziona anche senza internet), poi nei cataloghi. */
export async function resolveScan(item: ScanItem): Promise<ScanItem> {
  const [own] = await findDuplicates({ title: '', author: '', isbn: item.isbn })
  if (own) return { ...item, status: 'dup', title: own.title, author: own.author, dupOfId: own.id, selected: false }
  const r = await lookupIsbn(item.isbn)
  if (r.status !== 'ok') return { ...item, status: r.status }
  return withDuplicate({ ...item, ...r.book })
}

/** Dopo aver scritto o trovato titolo e autore: ce l'ho già? */
export async function withDuplicate(item: ScanItem): Promise<ScanItem> {
  const [dup] = await findDuplicates({ title: item.title, author: item.author, isbn: item.isbn })
  return dup ? { ...item, status: 'dup', dupOfId: dup.id, selected: false } : { ...item, status: 'ok', dupOfId: undefined, selected: true }
}

export async function saveScans(items: ScanItem[], pos: Position): Promise<{ added: string[]; copies: number }> {
  const added: string[] = []
  let copies = 0
  for (const i of items) {
    if (!i.selected || !scanReady(i)) continue
    // Un libro che c'è già (anche appena salvato) diventa una copia in più, mai un doppione.
    const [dup] = await findDuplicates({ title: i.title, author: i.author, isbn: i.isbn })
    if (dup) {
      await addCopy(dup.id)
      copies++
    } else added.push(await addBook({ title: i.title, author: i.author, isbn: i.isbn, publisher: i.publisher, year: i.year, unitId: pos.unitId, cell: pos.cell }))
  }
  return { added, copies }
}
