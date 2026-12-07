import { cropColor, type Box, type Pixels } from './pixels'
import { groupBooks } from './group'
import type { Rect, TextLine } from './lines'
import { guessFields, isReadable, judge, type Candidate } from './match'
import { CatalogError, searchCatalog } from './catalog'

export type FoundStatus = 'ok' | 'chk' | 'dup' | 'non'

/** Un libro trovato nella foto. Le misure sono frazioni della foto (0–1), per disegnare i riquadri. */
export type FoundBook = {
  id: string
  n: number
  boxes: { x0: number; x1: number; y0: number; y1: number }[]
  /** Ritaglio del dorso, come immagine. */
  crop: Blob
  /** Cosa si è letto sul dorso (può essere vuoto). */
  read: string
  /** Titolo e autore ricavati dalla lettura: solo un punto di partenza da correggere a mano. */
  guess?: { title: string; author: string }
  status: FoundStatus
  /** Titolo e autore: dal catalogo, scelti dall'utente o scritti a mano. Vuoti se ancora da decidere. */
  title: string
  author: string
  proposals: Candidate[]
  /** Chiave del catalogo scelta (per riconoscere le copie nella stessa foto). */
  key?: string
  copies: number
}

export type Analysis = { photo: Blob; aspect: number; books: FoundBook[]; catalogOffline: boolean }

export type Step = 'prepare' | 'spines' | 'read' | 'catalog' | 'done'
export type Progress = { step: Step; done: number; total: number; boxes?: FoundBook['boxes'] }

/** Strumenti usati dall'analisi: nelle prove si sostituiscono con finti. */
export type Deps = {
  read: (img: Pixels, onProgress: (rects: Rect[], done: number) => void, signal?: AbortSignal) => Promise<TextLine[]>
  search: (lines: string[], signal?: AbortSignal) => Promise<Candidate[]>
  encode: (img: Pixels) => Promise<Blob>
}

export const defaultDeps = (): Deps => ({
  read: async (img, onProgress, signal) => {
    const { readPhoto } = await import('./reader')
    return readPhoto(img, onProgress, signal)
  },
  search: searchCatalog,
  encode: (img) => pixelsToBlob(img),
})

export function pixelsToCanvas(p: Pixels): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = p.width
  c.height = p.height
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0)
  return c
}

async function pixelsToBlob(p: Pixels, quality = 0.85): Promise<Blob> {
  const c = pixelsToCanvas(p)
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', quality))
  if (!blob) throw new Error('Impossibile preparare l’immagine')
  return blob
}

/** Legge la foto e la porta a una misura comoda: scritte abbastanza grandi, ma senza pesare troppo. */
export async function loadPixels(file: Blob, maxSide = 2400): Promise<Pixels> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * scale)
  const h = Math.round(bmp.height * scale)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  const d = ctx.getImageData(0, 0, w, h)
  return { width: w, height: h, data: d.data }
}

/** Toglie i segni a caso ai bordi della lettura («| MOMO ME |» → «MOMO ME»). */
export function cleanRead(text: string): string {
  return text
    .replace(/[|[\]{}()<>_=~*#^\\/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\d]+|[^\p{L}\d.!?']+$/gu, '')
    .trim()
}

/** Riquadro dritto attorno a una scritta girata. */
function rectBox(r: Rect, img: Pixels): Box {
  const w = (Math.abs(r.ux) * r.len + Math.abs(r.uy) * r.h) / 2
  const h = (Math.abs(r.uy) * r.len + Math.abs(r.ux) * r.h) / 2
  return { x0: Math.max(0, r.cx - w), x1: Math.min(img.width, r.cx + w), y0: Math.max(0, r.cy - h), y1: Math.min(img.height, r.cy + h) }
}

let seq = 0
const newId = () => `f${Date.now().toString(36)}${(seq++).toString(36)}`

/**
 * Analizza la foto di un vano: trova le scritte, le legge, le unisce libro per libro e le cerca nel catalogo.
 * Non inventa: senza corrispondenza sicura il libro resta «da verificare».
 * I doppioni con la libreria si controllano dopo (vedi `markDuplicates`).
 */
export async function analyzeShelf(
  file: Blob,
  opts: { onProgress?: (p: Progress) => void; signal?: AbortSignal; deps?: Deps; pixels?: Pixels; photo?: Blob } = {},
): Promise<Analysis> {
  const deps = opts.deps ?? defaultDeps()
  const report = (p: Progress) => opts.onProgress?.(p)
  const check = () => {
    if (opts.signal?.aborted) throw new DOMException('Annullato', 'AbortError')
  }
  report({ step: 'prepare', done: 0, total: 1 })
  const img = opts.pixels ?? (await loadPixels(file))
  const photo = opts.photo ?? (await deps.encode(img))
  check()

  const fr = (b: Box) => ({ x0: b.x0 / img.width, x1: b.x1 / img.width, y0: b.y0 / img.height, y1: b.y1 / img.height })
  report({ step: 'spines', done: 0, total: 1 })
  let shown = false
  const lines = await deps.read(
    img,
    (rects, done) => {
      if (!shown) report({ step: 'spines', done: rects.length, total: rects.length, boxes: rects.map((r) => fr(rectBox(r, img))) })
      shown = true
      report({ step: 'read', done, total: rects.length })
    },
    opts.signal,
  )
  check()

  const groups = groupBooks(img, lines)
    .map((g) => ({ box: g.box, lines: g.lines.map((l) => cleanRead(l.text)).filter(Boolean) }))
    .filter((g) => isReadable(g.lines.join(' ')))
  report({ step: 'catalog', done: 0, total: groups.length, boxes: groups.map((g) => fr(g.box)) })

  let catalogOffline = false
  const books: FoundBook[] = []
  for (const [i, r] of groups.entries()) {
    check()
    report({ step: 'catalog', done: i, total: groups.length })
    const read = r.lines.join(' ')
    let candidates: Candidate[] = []
    if (!catalogOffline) {
      try {
        candidates = await deps.search(r.lines, opts.signal)
      } catch (e) {
        if (!(e instanceof CatalogError)) throw e
        catalogOffline = true
      }
    }
    const v = judge(read, candidates)
    const frac = fr(r.box)
    const crop = await deps.encode(cropColor(img, r.box))
    const base = { id: newId(), n: 0, boxes: [frac], crop, read, guess: guessFields(r.lines, candidates), proposals: v.proposals, copies: 1 }
    if (v.status === 'ok') {
      // Stesso libro due volte nella foto: una scheda con 2 copie.
      const twin = books.find((b) => b.key === v.match.key)
      if (twin) {
        twin.copies++
        twin.boxes.push(frac)
        continue
      }
      books.push({ ...base, status: 'ok', title: v.match.title, author: v.match.author, key: v.match.key })
    } else {
      books.push({ ...base, status: v.status, title: '', author: '' })
    }
  }
  report({ step: 'catalog', done: groups.length, total: groups.length })
  books.forEach((b, i) => (b.n = i + 1))
  report({ step: 'done', done: books.length, total: books.length })
  return { photo, aspect: img.width / img.height, books, catalogOffline }
}
