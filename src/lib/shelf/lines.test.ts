import { describe, expect, it } from 'vitest'
import { decode, textRects } from './lines'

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
