import { describe, expect, it } from 'vitest'
import { groupBooks } from './group'
import { decode, textRects, type TextLine } from './lines'
import type { Pixels } from './pixels'

/** Foto finta: strisce verticali di colore, una per libro. */
function stripes(colors: number[][], w = 100, h = 600): Pixels {
  const width = colors.length * w
  const data = new Uint8ClampedArray(width * h * 4)
  for (let i = 0; i < width * h; i++) data.set([...colors[Math.floor((i % width) / w)], 255], i * 4)
  return { width, height: h, data }
}
const down = (text: string, cx: number, cy: number, len = 150, hh = 24): TextLine => ({ cx, cy, ux: 0, uy: 1, len, h: hh, text, conf: 0.95 })
const flat = (text: string, cx: number, cy: number, len = 70, hh = 20): TextLine => ({ cx, cy, ux: 1, uy: 0, len, h: hh, text, conf: 0.95 })
const texts = (img: Pixels, l: TextLine[]) => groupBooks(img, l).map((b) => b.lines.map((x) => x.text))

describe('scritte dello stesso libro', () => {
  const img = stripes([[200, 30, 30], [30, 30, 30], [230, 220, 200]])
  it('unisce righe affiancate e lontane sullo stesso dorso, non quelle del libro accanto', () => {
    expect(texts(img, [down('KING', 30, 150), down('STEPHEN', 70, 150), down('THE DOME', 50, 400), down('SETA', 150, 300), down('PICKWICK', 50, 540, 60)])).toEqual([['STEPHEN', 'KING', 'THE DOME'], ['SETA']])
  })
  it('unisce le parole orizzontali una sopra l’altra', () => {
    expect(texts(img, [flat('E DEMONI', 250, 240), flat('ANGELI', 250, 210), flat('BROWN', 251, 270)])).toEqual([['ANGELI', 'E DEMONI', 'BROWN']])
  })
})

describe('lettore', () => {
  it('trova una scritta nella mappa e la allarga', () => {
    const map = new Float32Array(100 * 60)
    for (let y = 20; y < 30; y++) for (let x = 10; x < 70; x++) map[y * 100 + x] = 0.9
    const [r, ...rest] = textRects(map, 100, 60)
    expect(rest).toHaveLength(0)
    expect(Math.abs(r.ux)).toBe(1)
    expect(r.cx).toBeCloseTo(39.5)
    expect(r.len).toBeGreaterThan(60)
  })
  it('salta vuoti e ripetizioni', () => {
    const seq = [0, 1, 1, 0, 1, 2]
    const data = new Float32Array(seq.length * 3)
    seq.forEach((c, t) => (data[t * 3 + c] = 1))
    expect(decode({ data, dims: [1, seq.length, 3] }, ['', 'a', 'b']).text).toBe('aab')
  })
})
