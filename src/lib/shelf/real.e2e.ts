// @vitest-environment node
// Prova vera con il lettore di scritte (lenta): SHELF=percorso.rgba npx vitest run src/lib/shelf/real.e2e.ts --config vitest.e2e.config.ts
import fs from 'node:fs'
import { it } from 'vitest'
import { createWorker } from 'tesseract.js'
import { analyzeShelf } from './analyze'
import catalog from './fixtures/catalog.json'
import type { Pixels } from './pixels'

const toPPM = (p: Pixels) => {
  const head = Buffer.from(`P6\n${p.width} ${p.height}\n255\n`)
  const body = Buffer.alloc(p.width * p.height * 3)
  for (let i = 0, j = 0; i < p.data.length; i += 4) {
    body[j++] = p.data[i]
    body[j++] = p.data[i + 1]
    body[j++] = p.data[i + 2]
  }
  return Buffer.concat([head, body])
}

it('legge una foto vera', async () => {
  const buf = fs.readFileSync(process.env.SHELF!)
  const W = buf.readUInt32LE(0)
  const H = buf.readUInt32LE(4)
  const img = { width: W, height: H, data: new Uint8ClampedArray(buf.buffer, buf.byteOffset + 8, W * H * 4) }
  const worker = await createWorker('ita', 1, { langPath: 'node_modules/@tesseract.js-data/ita/4.0.0_best_int', cachePath: '/tmp/tess' })
  await worker.setParameters({ tessedit_pageseg_mode: '6' as never })
  const cat = catalog as Record<string, never[]>
  const t0 = Date.now()
  const res = await analyzeShelf(new Blob([]), {
    pixels: img,
    photo: new Blob([]),
    deps: {
      ocr: async (p) => {
        const r = await worker.recognize(toPPM(p))
        return { text: r.data.text.replace(/\s+/g, ' ').trim(), confidence: r.data.confidence }
      },
      search: async (read) => {
        const k = Object.keys(cat).find((k) => read.toUpperCase().includes(k))
        return k ? cat[k] : []
      },
      encode: async () => new Blob([]),
    },
  })
  for (const b of res.books)
    console.log(b.n, b.status, JSON.stringify(b.read), '→', b.title, '/', b.author, b.copies > 1 ? `(${b.copies} copie)` : '', '| proposte:', b.proposals.map((p) => p.title).join(' ; '), '| x', b.boxes.map((x) => x.x0.toFixed(2)).join(','))
  console.log('tempo', Date.now() - t0, 'ms')
  await worker.terminate()
}, 120000)
