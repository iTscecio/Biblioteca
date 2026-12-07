import { normalizeText } from './text'

/** Catalogo delle biblioteche italiane (OPAC SBN), tramite la funzione in supabase/functions/libri. Nessuna chiave. */
const BASE = 'https://dcxdupugqbjeutqyvtlw.supabase.co/functions/v1/libri'

export type SbnRecord = { id?: string; isbn?: string; author?: string; title?: string; published?: string; level?: string; type?: string }
export type SbnBook = { title: string; fullTitle: string; author: string; publisher?: string; year?: number }

/** «King, Stephen <1947-    >» → «Stephen King». */
export function sbnAuthor(raw: string): string {
  const [last, first] = raw.replace(/<[^>]*>/g, '').split(',').map((s) => s.trim())
  return first ? `${first} ${last}` : (last ?? '')
}

/** Dalla scheda di biblioteca ai dati di un libro. Restituisce null per audiolibri, film e schede incomplete. */
export function parseSbn(r: SbnRecord): SbnBook | null {
  if (r.type && !/testo a stampa/i.test(r.type)) return null
  // eslint-disable-next-line no-control-regex
  const clean = (r.title ?? '').replace(/[\u0000-\u001f\u0080-\u009f]/g, '').replace(/\s+/g, ' ').trim()
  const [head, ...rest] = clean.split(' / ')
  const whole = head
    .replace(/^\[?\d{1,2}\]?\s*:\s*/, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/(\p{L}['’]) (?=\p{L})/gu, '$1')
    .replace(/\s+/g, ' ')
    .trim()
  const [main, under] = whole.split(/ ?[:;=] /).map((t) => t.replace(/[\s.,;:]+$/, '').trim())
  const title = main
  // Sottotitolo corto e vero (non «romanzo»): «Young Sherlock Holmes. Nube mortale».
  const useful = under && under.length <= 25 && !/romanzo|thriller|racconti|giallo/i.test(under)
  const fullTitle = useful ? `${main}. ${under.charAt(0).toUpperCase()}${under.slice(1)}` : main
  // Senza autore principale si usa quello scritto dopo il titolo («/ Joël Dicker ; traduzione di…»).
  const stated = rest.join(' / ').split(' ; ')[0].replace(/\[|\]|\.{3}/g, '').replace(/^(di|a cura di)\s+/i, '').trim()
  const author = (r.author ? sbnAuthor(r.author) : stated).replace(/\s+/g, ' ')
  if (!title || !author) return null
  const pub = (r.published ?? '').replace(/[[\]\\!]/g, '')
  const publisher = pub.includes(' : ') ? pub.split(' : ')[1].split(/,| ; /)[0].trim() || undefined : undefined
  const year = Number(/(1[5-9]\d\d|20\d\d)/.exec(pub)?.[1]) || undefined
  return { title, fullTitle, author, publisher, year }
}

let last = 0
/** Restituisce null se il catalogo non risponde. */
export async function fetchSbn(params: { isbn: string } | { q: string }, signal?: AbortSignal): Promise<SbnBook[] | null> {
  const wait = last + 200 - Date.now()
  if (wait > 0) await new Promise((r) => setTimeout(r, wait))
  last = Date.now()
  try {
    const res = await fetch(`${BASE}?${new URLSearchParams(params)}`, { signal })
    if (!res.ok) return null
    const json = (await res.json()) as { books?: SbnRecord[] }
    return (json.books ?? []).map(parseSbn).filter((b): b is SbnBook => !!b)
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    return null
  }
}

/** Chiave uguale per tutte le edizioni dello stesso libro. */
export const sbnKey = (b: SbnBook) => `sbn:${normalizeText(b.title)}|${normalizeText(b.author)}`
