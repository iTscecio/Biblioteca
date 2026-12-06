import { addBook, addCopy, findDuplicates } from './books'
import type { FoundBook } from '../lib/shelf/analyze'
import type { Position } from '../components/PositionPicker'

/** Un libro della foto nella schermata di revisione. */
export type ReviewItem = FoundBook & {
  selected: boolean
  pos: Position
  /** Libro già in libreria con lo stesso titolo e autore (o ISBN). */
  dupOfId?: string
}

/** Prepara la revisione: posizione scelta, doppioni con la libreria, cosa parte già spuntato. */
export async function toReviewItems(found: FoundBook[], pos: Position): Promise<ReviewItem[]> {
  const items: ReviewItem[] = []
  for (const b of found) {
    let dupOfId: string | undefined
    let status = b.status
    if (b.status === 'ok') {
      const dups = await findDuplicates({ title: b.title, author: b.author })
      if (dups.length) {
        dupOfId = dups[0].id
        status = 'dup'
      }
    }
    // Partono spuntati solo i libri riconosciuti con sicurezza e non ancora in libreria.
    items.push({ ...b, status, dupOfId, pos: { ...pos }, selected: status === 'ok' })
  }
  return items
}

/** Pronto da salvare: titolo e autore ci sono. */
export const isReady = (i: ReviewItem) => !!i.title.trim() && !!i.author.trim()

/**
 * Salva i libri spuntati. Un libro già in libreria diventa una copia in più di quello esistente
 * (si arriva qui solo se l'utente l'ha scelto). Restituisce gli id dei libri nuovi.
 */
export async function saveReviewItems(items: ReviewItem[]): Promise<{ added: string[]; copies: number }> {
  const added: string[] = []
  let copies = 0
  for (const i of items) {
    if (!i.selected || !isReady(i)) continue
    if (i.dupOfId) {
      for (let k = 0; k < i.copies; k++) await addCopy(i.dupOfId)
      copies += i.copies
      continue
    }
    const dups = await findDuplicates({ title: i.title, author: i.author })
    if (dups.length) {
      // Scritto o scelto a mano un libro che c'era già: copia in più, mai un doppione.
      for (let k = 0; k < i.copies; k++) await addCopy(dups[0].id)
      copies += i.copies
      continue
    }
    added.push(await addBook({ title: i.title.trim(), author: i.author.trim(), unitId: i.pos.unitId, cell: i.pos.cell, copies: i.copies }))
  }
  return { added, copies }
}
