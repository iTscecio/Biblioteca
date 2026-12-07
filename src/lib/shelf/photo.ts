import type { Pixels } from './pixels'

/** Legge la foto e la porta a una misura comoda: scritte abbastanza grandi, ma senza pesare troppo. */
export async function loadPixels(file: Blob, maxSide = 2400): Promise<Pixels> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * scale)
  const h = Math.round(bmp.height * scale)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  const d = ctx.getImageData(0, 0, w, h)
  return { width: w, height: h, data: d.data }
}

/** Toglie i segni a caso ai bordi della lettura («| MOMO ME |» → «MOMO ME»). */
export function cleanRead(text: string): string {
  return text
    .replace(/[|[\]{}()<>_=~*#^\\/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\d]+|[^\p{L}\d.!?']+$/gu, '')
    .trim()
}
