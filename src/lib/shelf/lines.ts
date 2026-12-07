import { fuzzyContains } from './match'
import type { Pixels } from './pixels'

/**
 * Trova e legge le scritte di una foto, in qualunque verso (PP-OCRv5).
 * Qui c'è solo la matematica: i due modelli arrivano da fuori (`Models`).
 */

/** Una scritta: centro, verso di lettura (vettore lungo 1), lunghezza e altezza in pixel della foto. */
export type TextLine = { cx: number; cy: number; ux: number; uy: number; len: number; h: number; text: string; conf: number }

/** Rettangolo girato: `ux, uy` è il lato lungo. */
export type Rect = { cx: number; cy: number; ux: number; uy: number; len: number; h: number }

type Out = { data: Float32Array; dims: readonly number[] }
export type Models = {
  detect: (x: Float32Array, dims: number[]) => Promise<Out>
  recognize: (x: Float32Array, dims: number[]) => Promise<Out>
}

const DET_SIDE = 1600
const MEAN = [0.485, 0.456, 0.406]
const STD = [0.229, 0.224, 0.225]

/** Le lettere usano BGR: è l'ordine dei colori con cui i modelli sono stati allenati. */
const BGR = [2, 1, 0]

export async function findText(img: Pixels, models: Models): Promise<Rect[]> {
  const r = Math.min(1, DET_SIDE / Math.max(img.width, img.height))
  const W = Math.max(32, Math.round((img.width * r) / 32) * 32)
  const H = Math.max(32, Math.round((img.height * r) / 32) * 32)
  const x = new Float32Array(3 * W * H)
  const sx = img.width / W
  const sy = img.height / H
  const px = [0, 0, 0]
  for (let y = 0; y < H; y++) {
    for (let i = 0; i < W; i++) {
      sample(img, (i + 0.5) * sx - 0.5, (y + 0.5) * sy - 0.5, px)
      for (let c = 0; c < 3; c++) x[c * W * H + y * W + i] = (px[BGR[c]] / 255 - MEAN[c]) / STD[c]
    }
  }
  const out = await models.detect(x, [1, 3, H, W])
  return textRects(out.data, W, H).map((b) => scaleRect(b, sx, sy))
}

function scaleRect(b: Rect, sx: number, sy: number): Rect {
  // Le due scale sono quasi uguali (arrotondamento a 32): basta la media per le misure.
  const s = (sx + sy) / 2
  return { ...b, cx: b.cx * sx, cy: b.cy * sy, len: b.len * s, h: b.h * s }
}

/** Dalla mappa «qui c'è una scritta» ai rettangoli girati, uno per scritta. */
export function textRects(map: Float32Array, W: number, H: number): Rect[] {
  const seen = new Uint8Array(W * H)
  const stack: number[] = []
  const out: Rect[] = []
  for (let s = 0; s < map.length; s++) {
    if (seen[s] || map[s] <= 0.3) continue
    seen[s] = 1
    stack.push(s)
    let n = 0
    let sum = 0
    // Per il contorno bastano il primo e l'ultimo punto di ogni riga.
    const rows = new Map<number, [number, number]>()
    while (stack.length) {
      const i = stack.pop()!
      const x = i % W
      const y = (i - x) / W
      n++
      sum += map[i]
      const row = rows.get(y)
      if (!row) rows.set(y, [x, x])
      else {
        if (x < row[0]) row[0] = x
        if (x > row[1]) row[1] = x
      }
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue
          const j = ny * W + nx
          if (!seen[j] && map[j] > 0.3) {
            seen[j] = 1
            stack.push(j)
          }
        }
    }
    if (n < 16 || sum / n < 0.5) continue
    const pts: [number, number][] = []
    for (const [y, [a, b]] of rows) pts.push([a, y], [b, y])
    const rect = minAreaRect(pts)
    // La mappa segna solo il cuore della scritta: si allarga per prendere le lettere intere.
    const d = (rect.len * rect.h * 1.6) / (2 * (rect.len + rect.h) || 1)
    rect.len += 2 * d
    rect.h += 2 * d
    if (rect.h < 6) continue
    out.push(rect)
  }
  return out
}

/** Il rettangolo più piccolo che contiene i punti. */
export function minAreaRect(pts: [number, number][]): Rect {
  const hull = convexHull(pts)
  let best: Rect | undefined
  let bestArea = Infinity
  for (let i = 0; i < hull.length; i++) {
    const [ax, ay] = hull[i]
    const [bx, by] = hull[(i + 1) % hull.length]
    const l = Math.hypot(bx - ax, by - ay)
    const ux = l ? (bx - ax) / l : 1
    const uy = l ? (by - ay) / l : 0
    let a0 = Infinity
    let a1 = -Infinity
    let b0 = Infinity
    let b1 = -Infinity
    for (const [x, y] of hull) {
      const a = x * ux + y * uy
      const b = -x * uy + y * ux
      a0 = Math.min(a0, a)
      a1 = Math.max(a1, a)
      b0 = Math.min(b0, b)
      b1 = Math.max(b1, b)
    }
    const w = a1 - a0 + 1
    const h = b1 - b0 + 1
    if (w * h >= bestArea) continue
    bestArea = w * h
    const a = (a0 + a1) / 2
    const b = (b0 + b1) / 2
    const c = { cx: a * ux - b * uy, cy: a * uy + b * ux }
    best = w >= h ? { ...c, ux, uy, len: w, h } : { ...c, ux: -uy, uy: ux, len: h, h: w }
  }
  return best!
}

function convexHull(pts: [number, number][]): [number, number][] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: [number, number][]) => {
    const h: [number, number][] = []
    for (const q of list) {
      while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop()
      h.push(q)
    }
    h.pop()
    return h
  }
  const hull = [...half(p), ...half(p.reverse())]
  return hull.length ? hull : [pts[0]]
}

/** Colore in un punto qualunque della foto (media dei 4 pixel vicini). */
export function sample(img: Pixels, x: number, y: number, out: number[]) {
  const { width: w, height: h, data } = img
  const cx = Math.min(w - 1, Math.max(0, x))
  const cy = Math.min(h - 1, Math.max(0, y))
  const x0 = Math.floor(cx)
  const y0 = Math.floor(cy)
  const fx = cx - x0
  const fy = cy - y0
  const r = x0 < w - 1 ? 4 : 0
  const d = y0 < h - 1 ? w * 4 : 0
  const p = (y0 * w + x0) * 4
  for (let c = 0; c < 3; c++) {
    const top = data[p + c] * (1 - fx) + data[p + r + c] * fx
    const bot = data[p + d + c] * (1 - fx) + data[p + d + r + c] * fx
    out[c] = top * (1 - fy) + bot * fy
  }
}

/** Le direzioni in cui provare a leggere una scritta, la più probabile per prima. */
export function directions(b: Rect): [number, number][] {
  const right: [number, number] = b.ux >= 0 ? [b.ux, b.uy] : [-b.ux, -b.uy]
  const down: [number, number] = b.uy >= 0 ? [b.ux, b.uy] : [-b.ux, -b.uy]
  const up: [number, number] = [-down[0], -down[1]]
  if (Math.abs(b.ux) > Math.abs(b.uy)) {
    const dirs: [number, number][] = [right]
    // Quasi quadrata (una sigla, una parola corta): può anche essere girata.
    if (b.len < b.h * 1.5) dirs.push([-right[1], right[0]], [right[1], -right[0]])
    return dirs
  }
  return b.len < b.h * 1.5 ? [down, up, [down[1], -down[0]]] : [down, up]
}

/** Ritaglia una scritta raddrizzata, alta 48 pixel, pronta per essere letta. */
export function lineTensor(img: Pixels, b: Rect, [ux, uy]: [number, number]): { x: Float32Array; dims: number[] } {
  const along = Math.abs(ux * b.ux + uy * b.uy) > 0.7
  const len = along ? b.len : b.h
  const h = along ? b.h : b.len
  const s = h / 48
  const w = Math.max(16, Math.min(1600, Math.round(len / s)))
  const W = Math.max(320, w)
  const x = new Float32Array(3 * 48 * W)
  // Scritte grandi: si fa la media di più punti, altrimenti i bordi vengono a scalini.
  const k = Math.max(1, Math.min(4, Math.round(s)))
  const px = [0, 0, 0]
  const step = len / w
  for (let j = 0; j < 48; j++) {
    for (let i = 0; i < w; i++) {
      let r = 0
      let g = 0
      let bl = 0
      for (let q = 0; q < k * k; q++) {
        const a = (i + ((q % k) + 0.5) / k) * step - len / 2
        const v = (j + (Math.floor(q / k) + 0.5) / k) * s - h / 2
        sample(img, b.cx + a * ux - v * uy, b.cy + a * uy + v * ux, px)
        r += px[0]
        g += px[1]
        bl += px[2]
      }
      const n = k * k * 127.5
      const at = j * W + i
      x[at] = bl / n - 1
      x[48 * W + at] = g / n - 1
      x[2 * 48 * W + at] = r / n - 1
    }
  }
  return { x, dims: [1, 3, 48, W] }
}

/** Dalle probabilità alle lettere: si saltano i vuoti e le ripetizioni. */
export function decode(out: Out, chars: string[]): { text: string; conf: number } {
  const [, T, C] = out.dims
  let text = ''
  let sum = 0
  let n = 0
  let prev = 0
  for (let t = 0; t < T; t++) {
    let best = 0
    for (let c = 1; c < C; c++) if (out.data[t * C + c] > out.data[t * C + best]) best = c
    if (best && best !== prev) {
      text += chars[best]
      sum += out.data[t * C + best]
      n++
    }
    prev = best
  }
  return { text: text.replace(/\s+/g, ' ').trim(), conf: n ? sum / n : 0 }
}

/** Legge una scritta nel verso che dà il risultato più sicuro. */
async function readRect(img: Pixels, b: Rect, models: Models, chars: string[]): Promise<TextLine> {
  let best: TextLine | undefined
  for (const dir of directions(b)) {
    const { x, dims } = lineTensor(img, b, dir)
    const r = decode(await models.recognize(x, dims), chars)
    const along = Math.abs(dir[0] * b.ux + dir[1] * b.uy) > 0.7
    if (!best || r.conf > best.conf) best = { cx: b.cx, cy: b.cy, ux: dir[0], uy: dir[1], len: along ? b.len : b.h, h: along ? b.h : b.len, ...r }
    // Lettura già molto sicura: inutile provare gli altri versi.
    if (r.conf > 0.93 && r.text.length >= 4) break
  }
  return best!
}

/** Legge tutte le scritte della foto. */
export async function readLines(img: Pixels, models: Models, chars: string[], onProgress?: (rects: Rect[], done: number) => void): Promise<TextLine[]> {
  const rects = await findText(img, models)
  const lines: TextLine[] = []
  for (const [i, b] of rects.entries()) {
    onProgress?.(rects, i)
    const best = await readRect(img, b, models, chars)
    // Letta male: forse sono due righe attaccate («LA BAMBINA CHE AMAVA» / «TOM GORDON»). Si prova a dividerla.
    // Stesso sospetto se le lettere lette sono troppe per quello spazio.
    const cramped = best.conf < 0.9 && b.len < b.h * 3 && best.text.length * best.h * 0.28 > best.len
    if ((best.conf < 0.85 || cramped) && b.len > b.h * 1.5) {
      const halves: TextLine[] = []
      for (const side of [-1, 1]) {
        const d = side * b.h * 0.235
        halves.push(await readRect(img, { ...b, cx: b.cx - d * b.uy, cy: b.cy + d * b.ux, h: b.h * 0.53 }, models, chars))
      }
      // Se le due metà dicono la stessa cosa era una riga sola, tagliata a metà.
      const [t1, t2] = halves.map((l) => l.text.toLowerCase()).sort((p, q) => q.length - p.length)
      if (fuzzyContains(t1, t2) < 0.5 && halves.every((l) => l.conf >= (cramped ? 0.75 : 0.87) && l.text.length >= 3)) {
        lines.push(...halves)
        continue
      }
    }
    if (best.conf >= 0.6 && best.text.length > 1) lines.push(best)
  }
  onProgress?.(rects, rects.length)
  return lines
}
