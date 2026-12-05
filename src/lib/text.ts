/** Minuscolo, senza accenti né punteggiatura: per confronti e ricerche. */
export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Etichetta della fascia d'età: 10–14 anni, 15+ anni, Adulti. */
export function ageLabel(min?: number, max?: number): string | undefined {
  if (min == null && max == null) return undefined
  if (min != null && min >= 18 && max == null) return 'Adulti'
  if (min != null && max == null) return `${min}+ anni`
  if (min == null && max != null) return `fino a ${max} anni`
  if (min === max) return `${min} anni`
  return `${min}–${max} anni`
}

/** Colonna 0 + ripiano 1 → "A1". */
export function cellName(col: number, row: number): string {
  return String.fromCharCode(65 + col) + row
}

export function parseCell(cell: string): { col: number; row: number } | null {
  const m = /^([A-Z])(\d+)$/.exec(cell)
  if (!m) return null
  return { col: m[1].charCodeAt(0) - 65, row: Number(m[2]) }
}

export function pluralBooks(n: number): string {
  return n === 1 ? '1 libro' : `${n} libri`
}
