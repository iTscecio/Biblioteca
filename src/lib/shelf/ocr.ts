import type { Worker } from 'tesseract.js'

/** Il lettore di scritte gira sul telefono; i suoi file stanno nel sito stesso (cartella ocr). */
let workerPromise: Promise<Worker> | null = null

export type OcrResult = { text: string; confidence: number }

function ocrBase(): string {
  return new URL(`${import.meta.env.BASE_URL}ocr`, window.location.href).href
}

/** Avvia il lettore una volta sola (la prima volta scarica circa 5 MB, poi resta in memoria). */
export function getWorker(onLoading?: (p: number) => void): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker, PSM } = await import('tesseract.js')
      const base = ocrBase()
      const worker = await createWorker('ita', 1, {
        workerPath: `${base}/worker.min.js`,
        corePath: base,
        langPath: base,
        logger: (m: { status: string; progress: number }) => {
          if (m.status.startsWith('loading')) onLoading?.(m.progress)
        },
      })
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK })
      return worker
    })().catch((e) => {
      workerPromise = null
      throw e
    })
  }
  return workerPromise
}

export async function recognize(image: HTMLCanvasElement): Promise<OcrResult> {
  const worker = await getWorker()
  const r = await worker.recognize(image)
  return { text: r.data.text.replace(/\s+/g, ' ').trim(), confidence: r.data.confidence ?? 0 }
}
