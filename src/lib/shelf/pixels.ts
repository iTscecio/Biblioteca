/**
 * Elaborazione della foto, senza dipendenze: lavora su immagini «a pixel»
 * (stesso formato di ImageData) così si prova anche fuori dal browser.
 */
export type Pixels = { width: number; height: number; data: Uint8ClampedArray }

/** Un dorso trovato: da x0 a x1 (in pixel dell'immagine analizzata). */
export type SpineBox = { x0: number; x1: number; y0: number; y1: number }

export function toGray(img: Pixels): Float32Array {
  const { width, height, data } = img
  const g = new Float32Array(width * height)
  for (let i = 0, p = 0; i < g.length; i++, p += 4) g[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]
  return g
}

/**
 * Forza dei bordi verticali colonna per colonna: per ogni colonna, quante righe
 * hanno un salto di luminosità forte in orizzontale e poco in verticale.
 * I confini tra due libri sono linee lunghe e dritte, quindi danno valori alti;
 * le lettere dei titoli invece sono sparse.
 */
export function verticalEdgeProfile(gray: Float32Array, width: number, height: number, y0 = 0, y1 = height): Float32Array {
  const prof = new Float32Array(width)
  const rows = Math.max(1, y1 - y0)
  for (let x = 1; x < width - 1; x++) {
    let hits = 0
    for (let y = Math.max(1, y0); y < Math.min(height - 1, y1); y++) {
      const i = y * width + x
      const gx = Math.abs(gray[i + 1] - gray[i - 1])
      const gy = Math.abs(gray[i + width] - gray[i - width])
      if (gx > 18 && gx > gy * 1.5) hits++
    }
    prof[x] = hits / rows
  }
  return prof
}

function smooth(a: Float32Array, r: number): Float32Array {
  const out = new Float32Array(a.length)
  for (let i = 0; i < a.length; i++) {
    let s = 0
    let n = 0
    for (let k = -r; k <= r; k++) {
      const j = i + k
      if (j >= 0 && j < a.length) {
        s += a[j]
        n++
      }
    }
    out[i] = s / n
  }
  return out
}

/** Parte alta e bassa occupata dai libri: si scartano mensola, muro e ombre. */
function bookRows(gray: Float32Array, width: number, height: number): [number, number] {
  // Per ogni riga, quanta «attività» verticale c'è: le righe con i dorsi ne hanno molta.
  const act = new Float32Array(height)
  for (let y = 1; y < height - 1; y++) {
    let hits = 0
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x
      const gx = Math.abs(gray[i + 1] - gray[i - 1])
      const gy = Math.abs(gray[i + width] - gray[i - width])
      if (gx > 18 && gx > gy * 1.5) hits++
    }
    act[y] = hits / width
  }
  const s = smooth(act, Math.max(2, Math.round(height / 60)))
  const max = Math.max(...s)
  if (max <= 0) return [0, height]
  const lim = max * 0.25
  let top = 0
  while (top < height - 1 && s[top] < lim) top++
  let bottom = height - 1
  while (bottom > top && s[bottom] < lim) bottom--
  // Un po' di margine, e almeno metà foto.
  const pad = Math.round(height * 0.02)
  top = Math.max(0, top - pad)
  bottom = Math.min(height, bottom + pad)
  if (bottom - top < height * 0.35) return [0, height]
  return [top, bottom]
}

/**
 * Trova i dorsi. Un confine tra due libri è una colonna dove, per quasi tutta
 * l'altezza, a sinistra e a destra c'è un salto di colore oppure una riga scura
 * (l'ombra tra i libri). Si guarda la parte bassa dei libri, che arrivano tutti
 * alla mensola, mentre in alto le altezze cambiano. Le lettere dei titoli invece
 * danno salti solo a tratti, quindi non tagliano un dorso a metà.
 */
export function detectSpines(img: Pixels): SpineBox[] {
  const { width, height } = img
  const gray = toGray(img)
  const [y0, y1] = bookRows(gray, width, height)
  const bookH = y1 - y0
  const ya = Math.round(y1 - bookH * 0.62)
  const yb = Math.round(y1 - bookH * 0.06)
  const d = 2
  const prof = new Float32Array(width)
  for (let x = d + 1; x < width - d - 1; x++) {
    let hits = 0
    let n = 0
    for (let y = ya; y < yb; y++) {
      const r = y * width
      const l = gray[r + x - d]
      const c = gray[r + x]
      const rr = gray[r + x + d]
      if (Math.abs(l - rr) > 16 || c < Math.min(l, rr) - 10) hits++
      n++
    }
    prof[x] = n ? hits / n : 0
  }
  // Righe scure (l'ombra tra due libri): la colonna è più scura di entrambi i lati,
  // quasi per tutta l'altezza (le lettere scure di un titolo invece si fermano prima).
  const yShade = Math.round(y1 - bookH * 0.88)
  const shade = new Float32Array(width)
  for (let x = 4; x < width - 4; x++) {
    let hits = 0
    let n = 0
    for (let y = yShade; y < yb; y += 2) {
      const r = y * width
      const c = Math.min(gray[r + x], gray[r + x - 1], gray[r + x + 1])
      if (c < Math.min(gray[r + x - 4], gray[r + x + 4]) - 8) hits++
      n++
    }
    shade[x] = n ? hits / n : 0
  }
  const shadeNear = (x: number) => Math.max(...Array.from({ length: 7 }, (_, k) => shade[Math.min(width - 1, Math.max(0, x - 3 + k))]))
  const minW = Math.max(8, Math.round(Math.max(width * 0.02, bookH * 0.045)))
  const thr = 0.62

  // Zone sopra la soglia: in ognuna si prende il punto più forte come taglio.
  const raw: number[] = []
  let x = 0
  while (x < width) {
    if (prof[x] < thr) {
      x++
      continue
    }
    let best = x
    while (x < width && prof[x] >= thr * 0.8) {
      if (prof[x] > prof[best]) best = x
      x++
    }
    raw.push(best)
  }
  const peaks: number[] = []
  for (const p of raw) {
    const last = peaks[peaks.length - 1]
    if (last != null && p - last < minW) {
      if (prof[p] > prof[last]) peaks[peaks.length - 1] = p
    } else peaks.push(p)
  }

  // Strisce tra un taglio e l'altro.
  const cuts = [0, ...peaks, width]
  type Strip = { x0: number; x1: number; color: number[]; detail: number }
  const strips: Strip[] = []
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i]
    const b = cuts[i + 1]
    if (b - a < Math.max(4, minW * 0.5)) continue
    strips.push({ x0: a, x1: b, color: stripColor(img, a, b, ya, yb), detail: stripDetail(gray, width, a, b, y0, y1) })
  }

  // Due strisce vicine dello stesso colore, senza ombra in mezzo: è lo stesso libro.
  const merged: Strip[] = []
  for (const s of strips) {
    const prev = merged[merged.length - 1]
    if (prev && prev.x1 === s.x0 && colorDist(prev.color, s.color) < 18 && shadeNear(s.x0) < 0.62) {
      prev.x1 = s.x1
      prev.detail = Math.max(prev.detail, s.detail)
      continue
    }
    merged.push({ ...s })
  }

  // Colore del muro sopra i libri (se la foto lo mostra): le strisce di quel colore non sono libri.
  // Si confronta ogni striscia con il muro proprio sopra di lei (la luce cambia lungo la foto).
  const hasWall = y0 > height * 0.06

  const boxes: SpineBox[] = []
  for (const s of merged) {
    if (hasWall && colorDist(stripColor(img, s.x0, s.x1, 0, Math.max(1, y0 - 2)), s.color) < 26 && s.detail < 15) continue
    const w = s.x1 - s.x0
    if (w < minW) continue
    // Muro o spazio vuoto: poca variazione dentro, oppure troppo largo per essere un dorso.
    if (s.detail < 12) continue
    if (w > bookH * 0.45 && s.detail < 22) continue
    boxes.push({ x0: s.x0, x1: s.x1, y0, y1 })
  }
  return boxes
}

/** Colore tipico (mediana) di una striscia. */
function stripColor(img: Pixels, x0: number, x1: number, y0: number, y1: number): number[] {
  const ch: number[][] = [[], [], []]
  for (let y = y0; y < y1; y += 3) {
    for (let x = x0 + 2; x < x1 - 2; x += 2) {
      const p = (y * img.width + x) * 4
      ch[0].push(img.data[p])
      ch[1].push(img.data[p + 1])
      ch[2].push(img.data[p + 2])
    }
  }
  return ch.map((a) => {
    if (!a.length) return 0
    a.sort((m, n) => m - n)
    return a[a.length >> 1]
  })
}

function colorDist(a: number[], b: number[]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

/** Quanta variazione c'è dentro una striscia (deviazione standard dei grigi). */
function stripDetail(gray: Float32Array, width: number, x0: number, x1: number, y0: number, y1: number): number {
  let s = 0
  let s2 = 0
  let n = 0
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0 + 1; x < x1 - 1; x += 2) {
      const v = gray[y * width + x]
      s += v
      s2 += v * v
      n++
    }
  }
  if (!n) return 0
  const m = s / n
  return Math.sqrt(Math.max(0, s2 / n - m * m))
}

/**
 * Ritaglia un dorso e lo gira di 90° (senso orario o antiorario) così la scritta
 * diventa orizzontale; poi lo porta in bianco e nero con il testo scuro su chiaro.
 * `scale` ingrandisce o rimpicciolisce perché la scritta sia di misura comoda.
 */
export function cropForOcr(img: Pixels, box: SpineBox, dir: 'cw' | 'ccw', scale = 1): Pixels {
  const pad = Math.round((box.x1 - box.x0) * 0.04)
  const x0 = Math.max(0, box.x0 + pad)
  const x1 = Math.min(img.width, box.x1 - pad)
  const y0 = box.y0
  const y1 = box.y1
  const sw = x1 - x0
  const sh = y1 - y0
  // Dopo la rotazione: larghezza = altezza del dorso, altezza = larghezza del dorso.
  const ow = Math.max(1, Math.round(sh * scale))
  const oh = Math.max(1, Math.round(sw * scale))
  const gray = new Float32Array(ow * oh)
  const { data, width } = img
  for (let oy = 0; oy < oh; oy++) {
    for (let ox = 0; ox < ow; ox++) {
      // Ruotato in senso orario: (ox, oy) viene da (x = oy, y = sh-1-ox) del ritaglio.
      const sx = dir === 'cw' ? oy / scale : sw - 1 - oy / scale
      const sy = dir === 'cw' ? sh - 1 - ox / scale : ox / scale
      const px = Math.min(x1 - 1, Math.max(x0, Math.round(x0 + sx)))
      const py = Math.min(y1 - 1, Math.max(y0, Math.round(y0 + sy)))
      const p = (py * width + px) * 4
      gray[oy * ow + ox] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]
    }
  }
  const t = otsu(gray)
  // Se la maggior parte dei pixel è scura, lo sfondo è scuro e la scritta chiara: si inverte.
  let dark = 0
  for (const v of gray) if (v < t) dark++
  const invert = dark > gray.length / 2
  const out = new Uint8ClampedArray(ow * oh * 4)
  // Bordo bianco intorno: Tesseract legge meglio con un po' di margine.
  for (let i = 0; i < gray.length; i++) {
    let v = gray[i]
    if (invert) v = 255 - v
    const tt = invert ? 255 - t : t
    // Contrasto deciso ma non binario puro: aiuta con i caratteri sottili.
    const c = v < tt ? Math.max(0, (v - (tt - 60)) * 1.4) : 255
    out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = c
    out[i * 4 + 3] = 255
  }
  return addMargin({ width: ow, height: oh, data: out }, Math.round(oh * 0.25) + 6)
}

function addMargin(img: Pixels, m: number): Pixels {
  const w = img.width + m * 2
  const h = img.height + m * 2
  const data = new Uint8ClampedArray(w * h * 4).fill(255)
  for (let y = 0; y < img.height; y++) {
    data.set(img.data.subarray(y * img.width * 4, (y + 1) * img.width * 4), ((y + m) * w + m) * 4)
  }
  return { width: w, height: h, data }
}

/** Soglia di Otsu: il grigio che separa meglio scritta e sfondo. */
export function otsu(gray: Float32Array): number {
  const hist = new Array(256).fill(0)
  for (const v of gray) hist[Math.max(0, Math.min(255, Math.round(v)))]++
  const total = gray.length
  let sum = 0
  for (let i = 0; i < 256; i++) sum += i * hist[i]
  let sumB = 0
  let wB = 0
  let best = 0
  let thr = 127
  for (let i = 0; i < 256; i++) {
    wB += hist[i]
    if (!wB) continue
    const wF = total - wB
    if (!wF) break
    sumB += i * hist[i]
    const mB = sumB / wB
    const mF = (sum - sumB) / wF
    const between = wB * wF * (mB - mF) ** 2
    if (between > best) {
      best = between
      thr = i
    }
  }
  return thr
}

/** Ritaglio a colori del dorso, per mostrarlo nella revisione. */
export function cropColor(img: Pixels, box: SpineBox): Pixels {
  const w = box.x1 - box.x0
  const h = box.y1 - box.y0
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    const start = ((box.y0 + y) * img.width + box.x0) * 4
    data.set(img.data.subarray(start, start + w * 4), y * w * 4)
  }
  return { width: w, height: h, data }
}
