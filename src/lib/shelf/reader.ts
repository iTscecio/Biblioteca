import type { Rect, TextLine } from './lines'
import type { Pixels } from './pixels'
import type { ReaderMessage } from './reader.worker'

/** Cartella dei file del lettore (vedi scripts/copy-ocr.mjs): stanno nel sito stesso. */
const DIR = 'ocr/v2'

/**
 * Legge tutte le scritte della foto, sul telefono. La prima volta scarica il lettore (circa 17 MB).
 * Alla fine il processo si chiude: sull'iPhone la memoria serve libera.
 */
export function readPhoto(img: Pixels, onProgress: (rects: Rect[], done: number) => void, signal?: AbortSignal): Promise<TextLine[]> {
  // Il lettore della 0.5.0 non serve più: si libera lo spazio sul telefono.
  if ('caches' in window) void caches.delete('lettore-scritte').catch(() => {})
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./reader.worker.ts', import.meta.url), { type: 'module' })
    const stop = () => {
      worker.terminate()
      signal?.removeEventListener('abort', onAbort)
    }
    const onAbort = () => {
      stop()
      reject(new DOMException('Annullato', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort)
    worker.onmessage = (e: MessageEvent<ReaderMessage>) => {
      const m = e.data
      if (m.type === 'progress') return onProgress(m.rects, m.done)
      stop()
      if (m.type === 'done') resolve(m.lines)
      else reject(new Error(m.message))
    }
    worker.onerror = (e) => {
      stop()
      reject(new Error(e.message || 'Il lettore non parte'))
    }
    worker.postMessage({ img, base: new URL(`${import.meta.env.BASE_URL}${DIR}`, window.location.href).href })
  })
}
