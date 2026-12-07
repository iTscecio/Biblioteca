import type { Candidate } from './match'
import { readTokens } from './match'

/** Il catalogo gratuito di Open Library: niente chiavi, risponde a chiunque. */
const BASE = 'https://openlibrary.org/search.json'
const FIELDS = 'key,title,author_name,editions,editions.title,editions.language'

type Doc = { key: string; title: string; author_name?: string[]; editions?: { docs?: { title?: string }[] } }

export class CatalogError extends Error {}

/** Il catalogo a volte lascia un punto o spazi in fondo («Cuore.»). */
const tidy = (s: string) => s.replace(/[\s.,;:/]+$/, '').trim()

function toCandidate(d: Doc): Candidate | null {
  const authors = d.author_name ?? []
  if (!d.title || !authors.length) return null
  const ed = d.editions?.docs?.[0]?.title
  // Si mostra il titolo dell'edizione italiana quando c'è («La storia infinita», non «Die unendliche Geschichte»).
  const title = tidy(ed || d.title)
  return { key: d.key, title, author: tidy(authors[0]), authors, altTitles: ed && ed !== d.title ? [d.title] : [] }
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))
let last = 0

/** Una richiesta alla volta e mai troppo ravvicinate: il catalogo è gratuito e blocca chi corre. */
async function get(url: string, signal?: AbortSignal): Promise<Response | null> {
  await pause(Math.max(0, last + 350 - Date.now()))
  last = Date.now()
  try {
    const res = await fetch(url, { signal })
    return res.ok ? res : null
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    return null
  }
}

async function query(q: string, signal?: AbortSignal, limit = 8): Promise<Candidate[]> {
  const url = `${BASE}?limit=${limit}&lang=it&fields=${FIELDS}&q=${encodeURIComponent(q)}`
  const res = (await get(url, signal)) ?? (await pause(2000), await get(url, signal))
  if (!res) throw new CatalogError('Catalogo non raggiungibile')
  const json = (await res.json()) as { docs?: Doc[] }
  return (json.docs ?? []).map(toCandidate).filter((c): c is Candidate => !!c)
}

/**
 * Cerca nel catalogo le parole lette sul dorso: prima tutte insieme, poi (se la lettura ha qualche errore)
 * almeno una, e infine solo la riga più ricca, così un errore nel titolo non impedisce di arrivarci dall'autore.
 */
export async function searchCatalog(lines: string[], signal?: AbortSignal): Promise<Candidate[]> {
  const tokens = readTokens(lines.join(' ')).slice(0, 8)
  if (!tokens.length) return []
  const all = await query(tokens.join(' '), signal)
  if (all.length || tokens.length < 2) return all
  const found = new Map<string, Candidate>()
  const add = (list: Candidate[]) => list.forEach((c) => found.has(c.key) || found.set(c.key, c))
  add(await query(tokens.join(' OR '), signal, 30))
  const rows = lines.map((l) => readTokens(l)).filter((t) => t.length >= 2 && t.length < tokens.length)
  rows.sort((a, b) => b.join('').length - a.join('').length)
  if (rows.length) add(await query(rows[0].join(' '), signal, 30))
  return [...found.values()]
}
