/** Immagine «a pixel» (stesso formato di ImageData): così l'analisi si prova anche fuori dal browser. */
export type Pixels = { width: number; height: number; data: Uint8ClampedArray }

/** Riquadro dritto, in pixel della foto. */
export type Box = { x0: number; x1: number; y0: number; y1: number }

/** Ritaglio a colori di un libro, per mostrarlo nella revisione. */
export function cropColor(img: Pixels, box: Box): Pixels {
  const w = box.x1 - box.x0
  const h = box.y1 - box.y0
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    const start = ((box.y0 + y) * img.width + box.x0) * 4
    data.set(img.data.subarray(start, start + w * 4), y * w * 4)
  }
  return { width: w, height: h, data }
}
