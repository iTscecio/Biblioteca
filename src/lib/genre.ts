import { fetchDetails, fetchSbn, type SbnBook, type SbnDetails } from './sbn'
import { normalizeText } from './text'

/** Dalla classificazione di biblioteca (Dewey) al genere dell'app. */
export function deweyGenre(raw: string): string | undefined {
  const m = /(\d{3})(?:\.(\d+))?/.exec(raw)
  if (!m) return undefined
  const n = Number(m[1])
  if (n >= 800 && n < 900) {
    if (n >= 870 && n < 890) return 'Classici'
    if (/narrativa|romanz/i.test(raw)) return 'Narrativa'
    if (/poesia/i.test(raw)) return 'Poesia'
    if (n < 810 || n >= 890) return 'Saggistica'
    return ({ 1: 'Poesia', 2: 'Teatro', 3: 'Narrativa' } as Record<number, string>)[n % 10] ?? 'Saggistica'
  }
  if (m[0].startsWith('741.5')) return 'Fumetti'
  if (n === 641) return 'Cucina'
  if (n >= 910 && n < 920) return 'Viaggi'
  if (n >= 900 && !(n >= 920 && n < 930)) return 'Storia'
  if (n >= 500 && n < 600) return 'Scienza'
  if (n >= 700 && n < 780) return 'Arte'
  return 'Saggistica'
}

/** Genere scritto nella scheda: fumetti, collana di gialli o per ragazzi, altrimenti l'argomento. Mai indovinato. */
export function detailsGenre(d: SbnDetails): string | undefined {
  if (/fumett/i.test(d.size ?? '')) return 'Fumetti'
  if (/\b(giall[oi]|thriller|noir)\b/i.test(d.series ?? '')) return 'Gialli'
  if (/\b(ragazzi|junior|bambini|infanzia|battello a vapore|istrici)\b/i.test(d.series ?? '')) return 'Ragazzi'
  return d.dewey ? deweyGenre(d.dewey) : undefined
}

/** «XII, 140 p. ; 20 cm» → 140. */
export function parsePages(size?: string): number | undefined {
  return Number(/(\d+)\s*\]?\s*p(?:ag|\b)/i.exec(size ?? '')?.[1]) || undefined
}

const surname = (a: string) => normalizeText(a).split(' ').pop() ?? ''

/**
 * Genere e pagine di un libro. Le pagine solo dalla sua edizione; il genere, se lì manca
 * (succede spesso), dalle altre edizioni dello stesso libro.
 */
export async function bookDetails(b: { title: string; author: string; sbnId?: string; novel?: boolean }): Promise<{ genre?: string; pages?: number }> {
  const own = b.sbnId ? await fetchDetails(b.sbnId) : null
  const pages = parsePages(own?.size)
  const first = own && detailsGenre(own)
  if (first) return { genre: first, pages }
  const main = normalizeText(b.title.split('. ')[0])
  const q = `${main} ${surname(b.author)}`.trim().slice(0, 110)
  const same = ((await fetchSbn({ q })) ?? []).filter(
    (x: SbnBook) => x.id !== b.sbnId && surname(x.author) === surname(b.author) && [normalizeText(x.title), normalizeText(x.fullTitle)].some((t) => t === main || t === normalizeText(b.title)),
  )
  for (const x of same.slice(0, 7)) {
    const d = x.id ? await fetchDetails(x.id) : null
    const genre = d && detailsGenre(d)
    if (genre) return { genre, pages }
  }
  return { genre: b.novel || same.some((x) => x.novel) ? 'Narrativa' : undefined, pages }
}
