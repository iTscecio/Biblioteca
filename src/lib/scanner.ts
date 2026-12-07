/** Lettura dei codici a barre dalla fotocamera (Safari non ha un lettore suo: si usa ZXing). */
let ready: Promise<(img: ImageData) => Promise<string | undefined>> | null = null

export function loadScanner() {
  ready ??= (async () => {
    const [{ readBarcodes, prepareZXingModule }, { default: wasm }] = await Promise.all([import('zxing-wasm/reader'), import('zxing-wasm/reader/zxing_reader.wasm?url')])
    await prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasm : prefix + path) }, fireImmediately: true })
    return async (img: ImageData) => {
      const codes = (await readBarcodes(img, { formats: ['EAN13'], tryHarder: true, maxNumberOfSymbols: 4 })).filter((r) => r.isValid).map((r) => r.text)
      // Se c'è anche un altro codice (prezzo, etichetta del negozio), vince l'ISBN.
      return codes.find((c) => /^97[89]/.test(c)) ?? codes[0]
    }
  })().catch((e) => {
    ready = null
    throw e
  })
  return ready
}

/** Apre la fotocamera posteriore nel video e chiama `onCode` a ogni codice letto. Restituisce la funzione per spegnere tutto. */
export async function startScanner(video: HTMLVideoElement, onCode: (code: string) => void, signal: AbortSignal): Promise<void> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } })
  const stop = () => stream.getTracks().forEach((t) => t.stop())
  if (signal.aborted) return stop()
  signal.addEventListener('abort', stop)
  video.srcObject = stream
  await video.play().catch(() => {})
  const read = await loadScanner()
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  while (!signal.aborted) {
    const vw = video.videoWidth
    const vh = video.videoHeight
    if (vw && vh && !video.paused) {
      // La parte di video che si vede nel riquadro (object-fit: cover).
      const s = Math.max(video.clientWidth / vw, video.clientHeight / vh) || 1
      const w = Math.min(vw, video.clientWidth / s)
      const h = Math.min(vh, video.clientHeight / s)
      const k = Math.min(1, 1000 / Math.max(w, h))
      canvas.width = Math.round(w * k)
      canvas.height = Math.round(h * k)
      ctx.drawImage(video, (vw - w) / 2, (vh - h) / 2, w, h, 0, 0, canvas.width, canvas.height)
      const code = await read(ctx.getImageData(0, 0, canvas.width, canvas.height)).catch(() => undefined)
      if (code && !signal.aborted) onCode(code)
    }
    await new Promise((r) => setTimeout(r, 120))
  }
}
