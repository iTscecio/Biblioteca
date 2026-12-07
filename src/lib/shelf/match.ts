import { normalizeText } from '../text'

/** Un libro proposto dal catalogo. */
export type Candidate = { key: string; title: string; author: string; altTitles: string[]; authors: string[] }

export type Verdict =
  | { status: 'ok'; match: Candidate; proposals: Candidate[] }
  | { status: 'chk'; proposals: Candidate[] }
  | { status: 'non'; proposals: [] }

const STOP = new Set(['il', 'lo', 'la', 'le', 'gli', 'un', 'una', 'uno', 'del', 'della', 'dei', 'delle', 'di', 'da', 'e', 'ed', 'the', 'of', 'and', 'a', 'an', 'in', 'to', 'per', 'con', 'su', 'editore', 'edizioni', 'mondadori', 'einaudi', 'feltrinelli', 'adelphi', 'rizzoli', 'salani', 'garzanti', 'bompiani', 'oscar', 'tascabili', 'bur', 'newton'])
/** Editori, collane e bollini: stanno sul dorso ma non sono né titolo né autore. */
const NOISE = new Set(
  'adelphi bao best bestseller bestsellers bompiani bur corbaccio dea deagostini editore editori edizioni einaudi erickson euroclub fazi feltrinelli garzanti giunti grandibestsellers grandi guanda gold iperborea laterza longanesi marsilio minimum mondadori mondolibri newton compton teseo oscar piemme pickwick rizzoli salani sellerio sperling kupfer sonzogno superpocket tascabili tea un thriller di utet vallardi voland'.split(' '),
)

/** Una scritta fatta solo di editore o collana («PICKWICK», «GRANDI BESTSELLERS»). */
export function isNoise(text: string): boolean {
  const words = normalizeText(text).split(' ').filter(Boolean)
  return !words.some((w) => w.length >= 2 && !NOISE.has(w))
}

const VOWELS = /[aeiouy]/g

/** Lettere comprensibili: scarta i segni a caso che la lettura trova su legno e ombre. */
function plausible(t: string): boolean {
  if (t.length < 3 || /\d/.test(t)) return false
  const v = (t.match(VOWELS) ?? []).length / t.length
  if (v < 0.2 || v > 0.8) return false
  // Troppe consonanti di fila: non è una parola.
  return !/[^aeiouy]{5,}/.test(t)
}

/** Le parole utili di una lettura, per cercarle nel catalogo. */
export function readTokens(text: string): string[] {
  const out: string[] = []
  for (const t of normalizeText(text).split(' ')) {
    if (!t || STOP.has(t) || !plausible(t)) continue
    if (!out.includes(t)) out.push(t)
  }
  return out
}

/** Una lettura che contiene qualcosa di leggibile. */
export function isReadable(text: string): boolean {
  return readTokens(text).some((t) => t.length >= 4)
}

const compact = (s: string) => normalizeText(s).replace(/ /g, '')

/**
 * Quanto `needle` compare dentro `hay`, ammettendo errori di lettura:
 * 1 = c'è esattamente, 0 = per niente (distanza di modifica sulla parte migliore).
 */
export function fuzzyContains(hay: string, needle: string): number {
  const n = needle.length
  if (!n) return 0
  if (!hay.length) return 0
  if (hay.includes(needle)) return 1
  let prev = new Array(hay.length + 1).fill(0)
  for (let i = 1; i <= n; i++) {
    const cur = new Array(hay.length + 1)
    cur[0] = i
    for (let j = 1; j <= hay.length; j++) {
      const cost = needle[i - 1] === hay[j - 1] ? 0 : 1
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
    }
    prev = cur
  }
  const best = Math.min(...prev)
  return Math.max(0, 1 - best / n)
}

type Scored = { c: Candidate; title: number; titleLen: number; author: number; cover: number; words: number; score: number }

function scoreCandidate(read: string, c: Candidate): Scored {
  const hay = compact(read)
  let title = 0
  let titleLen = 0
  for (const t of [c.title, ...c.altTitles]) {
    // Si confronta il titolo senza sottotitolo («Sapiens. Da animali a dèi» → «Sapiens»).
    for (const variant of new Set([t, t.split(/[.:;(–-]/)[0]])) {
      const ct = compact(variant)
      if (ct.length < 3) continue
      const s = fuzzyContains(hay, ct)
      if (s > title || (s === title && ct.length > titleLen)) {
        title = s
        titleLen = ct.length
      }
    }
  }
  let author = 0
  let authorLen = 0
  for (const a of c.authors.length ? c.authors : [c.author]) {
    const parts = normalizeText(a).split(' ').filter((p) => p.length >= 3)
    const surname = parts[parts.length - 1]
    if (!surname) continue
    const s = fuzzyContains(hay, surname)
    if (s > author) {
      author = s
      authorLen = surname.length
    }
  }
  // Lettura parziale («L'ISOLA DEL»): quante parole lette stanno nel titolo o nell'autore.
  const tokens = readTokens(read)
  const target = compact([c.title, ...c.altTitles, ...c.authors].join(' '))
  const words = tokens.length ? tokens.filter((t) => fuzzyContains(target, t) >= 0.8).length / tokens.length : 0
  const explained = Math.min(hay.length, titleLen * title + (author >= 0.8 ? authorLen : 0))
  const cover = hay.length ? explained / hay.length : 0
  // I titoli molto corti («Momo», «Seta») si trovano dentro qualunque scritta: contano meno da soli.
  const short = titleLen <= 5
  const score = title * (short ? 0.45 : 0.6) + author * (short ? 0.4 : 0.25) + cover * 0.15 + words * 0.2
  return { c, title, titleLen, author, cover, words, score }
}

const surnameOf = (a: string) => normalizeText(a.split(',')[0].replace(/\(.*?\)/g, '')).split(' ').filter(Boolean).pop() ?? ''
const coreTitle = (t: string) => compact(t.replace(/\(.*?\)/g, ''))

/** Due schede del catalogo per lo stesso libro (edizioni diverse, titolo con o senza articolo…). */
export function sameBook(a: Candidate, b: Candidate): boolean {
  const sa = new Set((a.authors.length ? a.authors : [a.author]).map(surnameOf).filter(Boolean))
  const sb = (b.authors.length ? b.authors : [b.author]).map(surnameOf).filter(Boolean)
  if (sa.size && sb.length && !sb.some((x) => sa.has(x))) return false
  const ta = coreTitle(a.title)
  const tb = coreTitle(b.title)
  if (!ta || !tb) return false
  if (ta.includes(tb) || tb.includes(ta)) return true
  // Parole del titolo in comune, anche con piccole differenze («baron» e «barone»).
  const wa = readTokens(a.title.replace(/\(.*?\)/g, ''))
  const wb = readTokens(b.title.replace(/\(.*?\)/g, ''))
  const [short, long] = wa.length <= wb.length ? [wa, wb] : [wb, wa]
  if (!short.length) return false
  const hits = short.filter((w) => long.some((v) => fuzzyContains(v, w) >= 0.8 || fuzzyContains(w, v) >= 0.8)).length
  return hits / short.length >= 0.6 && hits >= Math.min(2, short.length)
}

/**
 * Decide cosa fare di un dorso confrontando quello che si è letto con i libri del catalogo.
 * Non inventa mai: «ok» solo se titolo (e, per i titoli corti, autore) sono davvero sul dorso
 * e non ci sono due libri diversi che potrebbero andare bene.
 */
export function judge(read: string, candidates: Candidate[]): Verdict {
  if (!isReadable(read)) return { status: 'non', proposals: [] }
  const scored = candidates.map((c, order) => ({ ...scoreCandidate(read, c), order }))

  // Si raggruppano le edizioni dello stesso libro; ogni gruppo vale quanto il suo membro migliore
  // e si mostra con la prima scheda del catalogo (la più rilevante, di solito la più pulita).
  type Group = { best: (typeof scored)[number]; rep: Candidate; members: typeof scored }
  const groups: Group[] = []
  for (const s of scored) {
    const g = groups.find((g) => g.members.some((m) => sameBook(m.c, s.c)))
    if (g) {
      g.members.push(s)
      if (s.score > g.best.score) g.best = s
    } else groups.push({ best: s, rep: s.c, members: [s] })
  }
  groups.sort((a, b) => b.best.score - a.best.score)

  const proposals = groups
    .filter((g) => (g.best.title >= 0.6 && g.best.score >= 0.4) || g.best.words >= 0.75)
    .slice(0, 3)
    .map((g) => g.rep)

  const strongOf = (g: Group) => {
    const b = g.best
    const titleLen = coreTitle(b.c.title).length
    return b.title >= 0.85 && (b.author >= 0.8 || (titleLen >= 14 && b.cover >= 0.6))
  }
  const strong = groups.filter(strongOf)
  // Se qualcuno ha anche l'autore giusto, contano solo quelli.
  const withAuthor = strong.filter((g) => g.best.author >= 0.8)
  const pool = withAuthor.length ? withAuthor : strong
  if (pool.length === 1) {
    const g = pool[0]
    // Rappresentante con l'autore giusto, se il gruppo ne ha uno.
    // Tra «Addicted» e «Addicted to you» vince il titolo più lungo che si legge davvero sul dorso.
    const good = g.members.filter((m) => m.author >= 0.8 && m.title >= 0.85)
    const rep = good.length ? good.reduce((a, b) => (b.titleLen * b.title > a.titleLen * a.title ? b : a)).c : g.rep
    return { status: 'ok', match: rep, proposals }
  }
  return { status: 'chk', proposals }
}

const capital = (w: string) => w.charAt(0).toUpperCase() + w.slice(1)
/** Tutto maiuscolo sul dorso → scrittura normale («IL CODICE DA VINCI» → «Il codice da vinci»). */
const sentence = (s: string) => (s === s.toUpperCase() ? capital(s.toLowerCase()) : s)
const names = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().split(' ').map(capital).join(' ') : s)

/**
 * Un punto di partenza per chi deve scrivere titolo e autore a mano: le parole lette, divise meglio che si può.
 * Se il catalogo conosce un autore che compare in una riga, l'autore è quella riga; altrimenti, di solito, è la prima.
 */
export function guessFields(lines: string[], candidates: Candidate[]): { title: string; author: string } {
  if (lines.length < 2) return { title: sentence(lines[0] ?? ''), author: '' }
  const known = lines.findIndex((l) =>
    candidates.some((c) => c.authors.some((a) => normalizeText(a).split(' ').filter((p) => p.length >= 3).every((p) => fuzzyContains(compact(l), p) >= 0.8) && compact(a).length >= compact(l).length * 0.6)),
  )
  // Nome e cognome su due righe («STEPHEN» / «KING»): due parole singole all'inizio, con altro dopo.
  const pair = known < 0 && lines.length > 2 && !lines[0].includes(' ') && !lines[1].includes(' ')
  const author = known >= 0 ? [known] : pair ? [0, 1] : [0]
  return { author: names(author.map((i) => lines[i]).join(' ')), title: sentence(lines.filter((_, i) => !author.includes(i)).join(' ')) }
}
