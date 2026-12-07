import * as ort from 'onnxruntime-web/wasm'
import chars from './chars.json'
import { readLines, type Models, type Rect, type TextLine } from './lines'
import type { Pixels } from './pixels'

/** Il lettore lavora in un processo a parte, così l'app non si blocca mentre legge. */
export type ReaderMessage = { type: 'progress'; rects: Rect[]; done: number } | { type: 'done'; lines: TextLine[] } | { type: 'error'; message: string }

const send = (m: ReaderMessage) => self.postMessage(m)

self.onmessage = async (e: MessageEvent<{ img: Pixels; base: string }>) => {
  try {
    const { img, base } = e.data
    ort.env.wasm.numThreads = 1
    ort.env.wasm.wasmPaths = { mjs: `${base}/ort.mjs`, wasm: `${base}/ort.wasm` }
    const load = async (file: string) => {
      const s = await ort.InferenceSession.create(`${base}/${file}`)
      return async (x: Float32Array, dims: number[]) => {
        const t = (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, dims) }))[s.outputNames[0]]
        return { data: t.data as Float32Array, dims: t.dims }
      }
    }
    const models: Models = { detect: await load('det.ort'), recognize: await load('rec-latin.onnx') }
    const lines = await readLines(img, models, chars, (rects, done) => send({ type: 'progress', rects, done }))
    send({ type: 'done', lines })
  } catch (err) {
    send({ type: 'error', message: String(err) })
  }
}
