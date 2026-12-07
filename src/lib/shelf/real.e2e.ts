// @vitest-environment node
// Prova vera con il lettore di scritte (lenta): SHELF=percorso.rgba npx vitest run --config vitest.e2e.config.ts --disable-console-intercept
import fs from 'node:fs'
import { it } from 'vitest'
import * as ort from 'onnxruntime-web/wasm'
import chars from './chars.json'
import { readLines, type Models, type TextLine } from './lines'
import { groupBooks } from './group'
import type { Pixels } from './pixels'

it('legge una foto vera', async () => {
  const load = async (f: string) => {
    const s = await ort.InferenceSession.create(new Uint8Array(fs.readFileSync(f)))
    return async (x: Float32Array, dims: number[]) => {
      const t = (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, dims) }))[s.outputNames[0]]
      return { data: t.data as Float32Array, dims: t.dims }
    }
  }
  ort.env.wasm.numThreads = 1
  let models: Models | undefined
  for (const f of process.env.SHELF!.split(',')) {
    const buf = fs.readFileSync(f)
    const W = buf.readUInt32LE(0)
    const H = buf.readUInt32LE(4)
    const img: Pixels = { width: W, height: H, data: new Uint8ClampedArray(buf.buffer, buf.byteOffset + 8, W * H * 4) }
    const t0 = Date.now()
    let lines: TextLine[]
    if (process.env.CACHE && fs.existsSync(`${f}.json`)) lines = JSON.parse(fs.readFileSync(`${f}.json`, 'utf8'))
    else {
      models ??= { detect: await load('models/det.ort'), recognize: await load('models/rec-latin.onnx') }
      lines = await readLines(img, models, chars)
      fs.writeFileSync(`${f}.json`, JSON.stringify(lines))
    }
    console.log(`\n=== ${f}: ${lines.length} scritte, ${Date.now() - t0} ms`)
    for (const b of groupBooks(img, lines)) console.log(`${String(b.box.x0).padStart(5)}-${b.box.x1} y${b.box.y0}-${b.box.y1}`, b.lines.map((l) => l.text).join(' / '))
  }
}, 300000)
