import { cleanRead, loadPixels } from './analyze'
import { searchCatalog } from './catalog'
import type { TextLine } from './lines'
import { guessFields, isNoise, isReadable, judge, type Candidate } from './match'

/** Sulla copertina titolo e autore sono le scritte più grandi: si tengono quelle, dall'alto in basso. */
export function coverLines(lines: TextLine[]): string[] {
  const good = lines.filter((l) => /\p{L}{2}/u.test(l.text) && !isNoise(l.text))
  const max = Math.max(0, ...good.map((l) => l.h))
  return good
    .filter((l) => l.h >= max * 0.3)
    .sort((a, b) => b.h - a.h)
    .slice(0, 6)
    .sort((a, b) => a.cy - b.cy)
    .map((l) => cleanRead(l.text))
    .filter(Boolean)
}

export type CoverResult = { read: string; guess: { title: string; author: string }; found: Candidate[] }

/** Legge la copertina sul telefono e cerca il libro. Lancia CatalogError se i cataloghi non rispondono. */
export async function readCover(file: Blob, signal?: AbortSignal): Promise<CoverResult> {
  const img = await loadPixels(file, 1600)
  const { readPhoto } = await import('./reader')
  return matchCover(coverLines(await readPhoto(img, () => {}, signal)), signal)
}

export async function matchCover(lines: string[], signal?: AbortSignal): Promise<CoverResult> {
  const read = lines.join(' ')
  if (!isReadable(read)) return { read, guess: { title: '', author: '' }, found: [] }
  const candidates = await searchCatalog(lines, signal)
  const v = judge(read, candidates)
  const list = v.status === 'ok' ? [v.match, ...v.proposals] : v.proposals
  const found = [...new Map(list.map((c) => [`${c.title}|${c.author}`.toLowerCase(), c])).values()].slice(0, 4)
  return { read, guess: guessFields(lines, candidates), found }
}
