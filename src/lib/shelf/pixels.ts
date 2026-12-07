/** Immagine «a pixel» (stesso formato di ImageData): così la lettura si prova anche fuori dal browser. */
export type Pixels = { width: number; height: number; data: Uint8ClampedArray }
