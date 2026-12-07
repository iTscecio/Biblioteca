import { sample, type TextLine } from './lines'
import { isNoise } from './match'
import type { Box, Pixels } from './pixels'

/** Un libro: le sue scritte, già in ordine di lettura, e il riquadro sulla foto. */
export type BookText = { lines: TextLine[]; box: Box }

/** La «fascia» del dorso attorno a una scritta: verso del dorso e distanza dei due bordi dal centro. */
type Band = { cx: number; cy: number; ax: number; ay: number; left: number; right: number; half: number }

const JUMP = 34

/**
 * Cerca i due bordi del dorso attorno a una scritta. Ci si allontana di lato, un passo alla volta,
 * guardando il colore tipico di una riga parallela al dorso: le lettere sono poche e non contano,
 * mentre al bordo (altro libro, ombra, mobile) il colore cambia di colpo.
 */
function findBand(img: Pixels, cx: number, cy: number, ax: number, ay: number, half: number, inner: number): Band {
  const max = Math.max(img.width, img.height) * 0.1
  const px = [0, 0, 0]
  const n = 41
  const tone = (d: number): number[] => {
    const ch: number[][] = [[], [], []]
    for (let i = 0; i < n; i++) {
      const a = ((i / (n - 1)) * 2 - 1) * half
      sample(img, cx + a * ax - d * ay, cy + a * ay + d * ax, px)
      for (let c = 0; c < 3; c++) ch[c].push(px[c])
    }
    return ch.map((v) => v.sort((p, q) => p - q)[n >> 1])
  }
  const walk = (sign: 1 | -1) => {
    const hist: number[][] = []
    for (let d = inner; d < max; d += 1.5) {
      const t = tone(sign * d)
      // Si confronta con pochi passi prima: luce e riflessi cambiano piano, un bordo no.
      const ref = hist[hist.length - 5] ?? hist[0]
      if (ref && Math.hypot(t[0] - ref[0], t[1] - ref[1], t[2] - ref[2]) > JUMP) return d
      hist.push(t)
    }
    return max
  }
  return { cx, cy, ax, ay, left: walk(-1), right: walk(1), half }
}

/** Posizione di un punto rispetto a una fascia: lungo il dorso e di lato. */
const rel = (b: { cx: number; cy: number; ax: number; ay: number }, x: number, y: number) => {
  const dx = x - b.cx
  const dy = y - b.cy
  return { a: dx * b.ax + dy * b.ay, d: -dx * b.ay + dy * b.ax }
}
const inside = (b: Band, x: number, y: number) => {
  const { d } = rel(b, x, y)
  return d > -b.left && d < b.right
}

/**
 * Mette insieme le scritte dello stesso libro («STEPHEN» + «KING» + «THE DOME»).
 * Funziona per i libri in piedi, con scritte lungo il dorso o in orizzontale, e per quelli coricati.
 */
export function groupBooks(img: Pixels, all: TextLine[]): BookText[] {
  const lines = all.filter((l) => /\p{L}{2}/u.test(l.text))
  const parent = lines.map((_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  const join = (i: number, j: number) => (parent[find(i)] = find(j))
  const vertical = lines.map((l) => Math.abs(l.uy) > Math.abs(l.ux))
  const maxGap = Math.max(img.width, img.height) * 0.2

  // Scritte orizzontali una sopra l'altra («ANGELI» / «E DEMONI» / «DAN» / «BROWN»): dorso in piedi.
  const stacked = lines.map(() => false)
  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length; j++) {
      if (vertical[i] || vertical[j]) continue
      const a = lines[i]
      const b = lines[j]
      const dy = Math.abs(a.cy - b.cy)
      if (dy > (a.h + b.h) * 0.3 && dy < maxGap * 0.5 && Math.abs(a.cx - b.cx) < Math.max(a.len, b.len) * 0.25) {
        join(i, j)
        stacked[i] = stacked[j] = true
      }
    }
  // Coricata: scritta orizzontale lunga e senza altre sopra o sotto.
  const lying = lines.map((l, i) => !vertical[i] && !stacked[i] && l.len > l.h * 4.5)
  // Sulla stessa riga di una coricata, anche se corta: è l'editore o l'autore dello stesso libro.
  const isLong = [...lying]
  lines.forEach((l, i) => {
    if (vertical[i] || stacked[i] || lying[i]) return
    lying[i] = lines.some((m, j) => {
      const r = rel({ cx: m.cx, cy: m.cy, ax: m.ux, ay: m.uy }, l.cx, l.cy)
      return isLong[j] && Math.abs(r.d) < m.h * 0.6 && Math.abs(r.a) - (m.len + l.len) / 2 < maxGap
    })
  })

  const bands = lines.map((l, i) => {
    if (vertical[i] || lying[i]) return findBand(img, l.cx, l.cy, l.ux, l.uy, l.len * 0.6, l.h * 0.4)
    // Parola orizzontale su un dorso in piedi: il dorso va dall'alto in basso.
    return findBand(img, l.cx, l.cy, -l.uy, l.ux, l.h * 3, l.len * 0.45)
  })

  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length; j++) {
      if (lying[i] !== lying[j] || find(i) === find(j)) continue
      const a = lines[i]
      const b = lines[j]
      const ra = rel(bands[i], b.cx, b.cy)
      const rb = rel(bands[j], a.cx, a.cy)
      const ext = (k: number) => (vertical[k] || lying[k] ? lines[k].len : lines[k].h) / 2
      if (Math.abs(ra.a) - ext(i) - ext(j) > maxGap) continue
      const off = Math.min(Math.abs(ra.d), Math.abs(rb.d))
      // Sulla stessa riga: stesso dorso. Altrimenti servono i bordi: ognuna deve stare nella fascia dell'altra.
      const thick = Math.min(vertical[i] || lying[i] ? a.h : a.len, vertical[j] || lying[j] ? b.h : b.len)
      const sameRow = off < thick * 0.4
      const mutual = inside(bands[i], b.cx, b.cy) && inside(bands[j], a.cx, a.cy)
      // Due righe dello stesso blocco («Sveva Casati» / «Modignani»): affiancate e così vicine che i riquadri si toccano, oppure quasi e con un bordo solo.
      const close =
        vertical[i] && vertical[j] && a.uy * b.uy > 0 && Math.abs(ra.a) < Math.max(a.len, b.len) / 2 &&
        off < (a.h + b.h) * 0.65 && (off < (a.h + b.h) * 0.45 || inside(bands[i], b.cx, b.cy) || inside(bands[j], a.cx, a.cy))
      if (sameRow || mutual || close) join(i, j)
    }

  const groups = new Map<number, number[]>()
  lines.forEach((_, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), i]))
  const out: BookText[] = []
  for (const ids of groups.values()) {
    const useful = ids.filter((i) => !isNoise(lines[i].text))
    if (!useful.length) continue
    out.push({ lines: readingOrder(useful.map((i) => lines[i])), box: bookBox(img, ids.map((i) => lines[i]), ids.map((i) => bands[i])) })
  }
  return out.sort((a, b) => a.box.x0 + a.box.x1 - b.box.x0 - b.box.x1)
}

/** Ordine di lettura: prima i blocchi lungo il dorso, poi le righe dentro ogni blocco. */
function readingOrder(lines: TextLine[]): TextLine[] {
  const main = lines.reduce((a, b) => (b.len > a.len ? b : a))
  const horizontal = Math.abs(main.ux) > Math.abs(main.uy)
  const pos = lines.map((l) => {
    const dx = l.cx - main.cx
    const dy = l.cy - main.cy
    const a = dx * main.ux + dy * main.uy
    const along = Math.abs(l.ux * main.ux + l.uy * main.uy) > 0.7
    const e = (along ? l.len : l.h) / 2
    return { l, s: a - e, e: a + e, d: -dx * main.uy + dy * main.ux }
  })
  if (horizontal && lines.length > 1 && pos.some((p) => Math.abs(p.d) > main.h)) return pos.sort((p, q) => p.d - q.d).map((p) => p.l)
  pos.sort((p, q) => p.s - q.s)
  const blocks: (typeof pos)[] = []
  let end = -Infinity
  for (const p of pos) {
    // Due righe affiancate per buona parte della lunghezza sono lo stesso blocco.
    if (blocks.length && end - p.s > (p.e - p.s) * 0.4) blocks[blocks.length - 1].push(p)
    else blocks.push([p])
    end = Math.max(end, p.e)
  }
  return blocks.flatMap((b) => b.sort((p, q) => p.d - q.d).map((p) => p.l))
}

/** Riquadro dritto che contiene le scritte e, di lato, il dorso (se i bordi si sono trovati). */
function bookBox(img: Pixels, lines: TextLine[], bands: Band[]): Box {
  const xs: number[] = []
  const ys: number[] = []
  lines.forEach((l, i) => {
    const b = bands[i]
    const onAxis = Math.abs(l.ux * b.ax + l.uy * b.ay) > 0.7
    const half = (onAxis ? l.len : l.h) / 2 + 12
    const thick = (onAxis ? l.h : l.len) / 2
    const lim = Math.max(thick + 4, Math.max(img.width, img.height) * 0.05)
    for (const a of [-half, half])
      for (const d of [-Math.max(thick, Math.min(b.left, lim)), Math.max(thick, Math.min(b.right, lim))]) {
        xs.push(b.cx + a * b.ax - d * b.ay)
        ys.push(b.cy + a * b.ay + d * b.ax)
      }
  })
  const clamp = (v: number, m: number) => Math.round(Math.min(m, Math.max(0, v)))
  const x0 = clamp(Math.min(...xs), img.width - 2)
  const y0 = clamp(Math.min(...ys), img.height - 2)
  return { x0, y0, x1: Math.max(x0 + 2, clamp(Math.max(...xs), img.width)), y1: Math.max(y0 + 2, clamp(Math.max(...ys), img.height)) }
}
