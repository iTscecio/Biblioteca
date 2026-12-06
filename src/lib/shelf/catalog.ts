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

async function query(q: string, signal?: AbortSignal): Promise<Candidate[]> {
  const url = `${BASE}?limit=8&lang=it&fields=${FIELDS}&q=${encodeURIComponent(q)}`
  let res: Response
  try {
    res = await fetch(url, { signal })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new CatalogError('Catalogo non raggiungibile')
  }
  if (!res.ok) throw new CatalogError('Catalogo non raggiungibile')
  const json = (await res.json()) as { docs?: Doc[] }
  return (json.docs ?? []).map(toCandidate).filter((c): c is Candidate => !!c)
}

/**
 * Cerca nel catalogo le parole lette sul dorso: prima tutte insieme,
 * poi (se la lettura ha qualche errore e non trova niente) almeno una.
 */
export async function searchCatalog(read: string, signal?: AbortSignal): Promise<Candidate[]> {
  const tokens = readTokens(read).slice(0, 8)
  if (!tokens.length) return []
  const all = await query(tokens.join(' '), signal)
  if (all.length) return all
  if (tokens.length < 2) return []
  return query(tokens.join(' OR '), signal)
}
