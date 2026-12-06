import { cropColor, cropForOcr, detectSpines, type Pixels, type SpineBox } from './pixels'
import { isReadable, judge, readTokens, type Candidate } from './match'
import { CatalogError, searchCatalog } from './catalog'
import type { OcrResult } from './ocr'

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
  ocr: (img: Pixels) => Promise<OcrResult>
  search: (read: string, signal?: AbortSignal) => Promise<Candidate[]>
  encode: (img: Pixels) => Promise<Blob>
}

export const defaultDeps = (): Deps => ({
  ocr: async (img) => {
    const { recognize } = await import('./ocr')
    return recognize(pixelsToCanvas(img))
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

/** Legge la foto e la porta a una misura comoda: dorsi abbastanza larghi, ma senza pesare troppo. */
export async function loadPixels(file: Blob, maxSide = 1600): Promise<Pixels> {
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

/**
 * Legge un dorso nei due versi possibili (dal basso in alto e dall'alto in basso).
 * Restituisce le letture leggibili, la più sicura per prima.
 */
async function readSpine(img: Pixels, box: SpineBox, deps: Deps): Promise<string[]> {
  const w = box.x1 - box.x0
  // Una volta girato, il dorso deve essere alto circa 130 pixel: scritte di misura comoda.
  const scale = Math.min(3, Math.max(0.4, 130 / w))
  const reads: OcrResult[] = []
  for (const dir of ['ccw', 'cw'] as const) {
    const r = await deps.ocr(cropForOcr(img, box, dir, scale))
    reads.push(r)
    // Lettura già molto sicura: inutile provare l'altro verso.
    if (r.confidence >= 85 && isReadable(r.text)) break
  }
  // La lettura «al contrario» dà spesso cifre e consonanti a caso: conta anche quante parole sono plausibili.
  const quality = (t: string) => {
    const raw = t.split(/\s+/).filter((w) => w.length >= 2).length
    return raw ? readTokens(t).length / raw : 0
  }
  const scored = reads
    .filter((r) => isReadable(r.text))
    .map((r) => ({ text: cleanRead(r.text), score: r.confidence * (0.4 + quality(r.text)) }))
    .sort((a, b) => b.score - a.score)
  // Se la seconda lettura non è molto peggio, si tengono entrambe e decide il catalogo.
  return scored.filter((r, i) => i === 0 || r.score >= scored[0].score * 0.7).map((r) => r.text)
}

/** Toglie i segni a caso ai bordi della lettura («| MOMO ME |» → «MOMO ME»). */
export function cleanRead(text: string): string {
  return text
    .replace(/[|[\]{}()<>_=~*#^\\/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\d]+|[^\p{L}\d.!?']+$/gu, '')
    .trim()
}

const RANK = { ok: 3, chk: 1, non: 0 } as const

let seq = 0
const newId = () => `f${Date.now().toString(36)}${(seq++).toString(36)}`

/**
 * Analizza la foto di un vano: trova i dorsi, legge le scritte, cerca nel catalogo.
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

  const boxes = detectSpines(img)
  const fr = (b: SpineBox) => ({ x0: b.x0 / img.width, x1: b.x1 / img.width, y0: b.y0 / img.height, y1: b.y1 / img.height })
  report({ step: 'spines', done: boxes.length, total: boxes.length, boxes: boxes.map(fr) })

  type Raw = { box: SpineBox; reads: string[] }
  const raws: Raw[] = []
  for (const [i, box] of boxes.entries()) {
    check()
    report({ step: 'read', done: i, total: boxes.length })
    const reads = await readSpine(img, box, deps)
    const edge = box.x0 <= 2 || box.x1 >= img.width - 2
    const wide = box.x1 - box.x0 > (box.y1 - box.y0) * 0.4
    // Strisce illeggibili sul bordo della foto o troppo larghe: muro, ante, libri tagliati. Si lasciano fuori.
    if (!reads.length && (edge || wide)) continue
    raws.push({ box, reads })
  }
  report({ step: 'read', done: boxes.length, total: boxes.length })

  let catalogOffline = false
  const readable = raws.filter((r) => r.reads.length)
  const books: FoundBook[] = []
  let searched = 0
  for (const r of raws) {
    check()
    let read = r.reads[0] ?? ''
    let v = judge(read, [])
    if (r.reads.length && !catalogOffline) {
      report({ step: 'catalog', done: searched, total: readable.length })
      for (const attempt of r.reads) {
        let candidates: Candidate[] = []
        try {
          candidates = await deps.search(attempt, opts.signal)
        } catch (e) {
          if ((e as Error).name === 'AbortError') throw e
          if (e instanceof CatalogError) {
            catalogOffline = true
            break
          }
          throw e
        }
        const tryV = judge(attempt, candidates)
        const better = RANK[tryV.status] > RANK[v.status] || (tryV.status === v.status && tryV.proposals.length > v.proposals.length)
        if (better || attempt === r.reads[0]) {
          v = tryV
          read = attempt
        }
        if (v.status === 'ok') break
      }
      searched++
    }
    const frac = fr(r.box)
    const crop = await deps.encode(cropColor(img, r.box))
    const base = { id: newId(), n: 0, boxes: [frac], crop, read, proposals: v.proposals, copies: 1 }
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
  report({ step: 'catalog', done: readable.length, total: readable.length })
  books.forEach((b, i) => (b.n = i + 1))
  report({ step: 'done', done: books.length, total: books.length })
  return { photo, aspect: img.width / img.height, books, catalogOffline }
}
