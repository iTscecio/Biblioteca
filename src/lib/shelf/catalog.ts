import { normalizeText } from '../text'
import type { Candidate } from './match'
import { judge, readTokens } from './match'
import { fetchSbn, sbnKey } from '../sbn'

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

/** Apostrofo perso nella lettura: «lenigma» → «enigma». */
const unglue = (t: string) => (t.length >= 6 && /^l[aeiou]/.test(t) ? t.slice(1) : t)

/**
 * Cerca i libri con le parole lette sul dorso: prima nelle biblioteche italiane (SBN), poi in Open Library.
 * Se una parola è letta male la ricerca non trova niente: si riprova togliendo una parola alla volta.
 * Ci si ferma appena un libro corrisponde con sicurezza.
 */
export async function searchCatalog(lines: string[], signal?: AbortSignal): Promise<Candidate[]> {
  const tokens = readTokens(lines.join(' ')).slice(0, 8)
  if (!tokens.length) return []
  const read = lines.join(' ')
  const found = new Map<string, Candidate>()
  const add = (list: Candidate[]) => list.forEach((c) => found.has(c.key) || found.set(c.key, c))
  const sure = () => judge(read, [...found.values()]).status === 'ok'
  let sbnUp = true
  let olUp = true
  const tried = new Set<string>()
  const sbn = async (words: string[]) => {
    const q = words.join(' ')
    if (!sbnUp || q.length < 3 || tried.has(q)) return
    tried.add(q)
    const books = await fetchSbn({ q }, signal)
    if (!books) sbnUp = false
    else
      for (const b of books)
        // Anche il titolo intero: sul dorso può esserci («Young Sherlock Holmes. Nube mortale») oppure no.
        add([...new Set([b.title, b.fullTitle])].map((title) => ({ key: sbnKey({ ...b, title }), title, author: b.author, authors: [b.author], altTitles: [] })))
  }
  const ol = async (q: string, limit?: number) => {
    if (!olUp) return
    try {
      add(await query(q, signal, limit))
    } catch (e) {
      if (!(e instanceof CatalogError)) throw e
      olUp = false
    }
  }

  await sbn(tokens)
  if (sure()) return [...found.values()]
  await ol(tokens.join(' '))
  if (sure() || tokens.length < 2) return finish()
  // Le parole lunghe sono le più facili da leggere male (o attaccate tra loro): si tolgono per prime.
  const drops = tokens.length > 2 ? [...tokens].sort((a, b) => b.length - a.length).slice(0, 2) : []
  // Più errori nello stesso dorso: si prova con metà delle parole per volta.
  const half = Math.ceil(tokens.length / 2)
  const halves = tokens.length >= 5 ? [tokens.slice(0, half), tokens.slice(half)] : []
  const row = lines.map((l) => readTokens(l)).filter((t) => t.length >= 2).sort((a, b) => b.join('').length - a.join('').length)[0]
  for (const attempt of [tokens.map(unglue), ...drops.map((d) => tokens.filter((w) => w !== d)), ...halves, ...(row ? [row] : [])]) {
    await sbn(attempt)
    if (sure()) return finish()
  }
  await ol(tokens.join(' OR '), 30)
  return finish()

  function finish(): Candidate[] {
    if (!sbnUp && !olUp && !found.size) throw new CatalogError('Catalogo non raggiungibile')
    return [...found.values()]
  }
}

/** Ricerca con parole scritte a mano: i libri trovati, nell'ordine del catalogo e senza ripetere le edizioni. */
export async function searchWords(text: string, signal?: AbortSignal): Promise<Candidate[]> {
  const q = normalizeText(text).slice(0, 110)
  if (q.length < 3) return []
  const books = await fetchSbn({ q }, signal)
  if (books?.length) {
    const unique = new Map(books.map((b) => [sbnKey(b), { key: sbnKey(b), title: b.fullTitle, author: b.author, authors: [b.author], altTitles: [] }]))
    return [...unique.values()].slice(0, 6)
  }
  try {
    return (await query(q, signal)).slice(0, 6)
  } catch (e) {
    // «Non c'è» solo se almeno un catalogo ha risposto.
    if (books && e instanceof CatalogError) return []
    throw e
  }
}
