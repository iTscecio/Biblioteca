// Copia in public/ocr i file del lettore di scritte (PP-OCRv5 + onnxruntime), così l'app li prende
// dal suo stesso sito e non da servizi esterni. Si esegue prima di dev e build.
import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
rmSync(join(root, 'public', 'ocr'), { recursive: true, force: true })
// La cartella ha un numero: i telefoni tengono in memoria questi file, se cambiano va cambiato anche lui (vedi reader.ts).
const out = join(root, 'public', 'ocr', 'v2')
mkdirSync(out, { recursive: true })
const files = [
  ['node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', 'ort.mjs'],
  ['node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', 'ort.wasm'],
  ['models/det.ort', 'det.ort'],
  ['models/rec-latin.onnx', 'rec-latin.onnx'],
]
for (const [from, to] of files) {
  const src = join(root, from)
  if (!existsSync(src)) throw new Error(`Manca ${from}: esegui npm install`)
  copyFileSync(src, join(out, to))
}
console.log(`Lettore di scritte copiato in public/ocr/v2 (${files.length} file)`)
