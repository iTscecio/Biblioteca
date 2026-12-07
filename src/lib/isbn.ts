/** Strumenti per i codici ISBN (10 e 13 cifre). */

export function cleanIsbn(raw: string): string {
  return raw.toUpperCase().replace(/[^0-9X]/g, '')
}

export function isValidIsbn10(code: string): boolean {
  if (!/^\d{9}[\dX]$/.test(code)) return false
  let sum = 0
  for (let i = 0; i < 10; i++) {
    const v = code[i] === 'X' ? 10 : Number(code[i])
    sum += v * (10 - i)
  }
  return sum % 11 === 0
}

export function isValidIsbn13(code: string): boolean {
  if (!/^\d{13}$/.test(code)) return false
  let sum = 0
  for (let i = 0; i < 13; i++) sum += Number(code[i]) * (i % 2 === 0 ? 1 : 3)
  return sum % 10 === 0
}

export function isbn10to13(code10: string): string {
  const core = '978' + code10.slice(0, 9)
  let sum = 0
  for (let i = 0; i < 12; i++) sum += Number(core[i]) * (i % 2 === 0 ? 1 : 3)
  return core + ((10 - (sum % 10)) % 10)
}

/** 978… → vecchio codice a 10 cifre (i 979 non ce l'hanno). */
export function isbn13to10(code13: string): string | undefined {
  if (!code13.startsWith('978')) return undefined
  const core = code13.slice(3, 12)
  let sum = 0
  for (let i = 0; i < 9; i++) sum += Number(core[i]) * (10 - i)
  const c = (11 - (sum % 11)) % 11
  return core + (c === 10 ? 'X' : c)
}

/**
 * Normalizza un ISBN: un ISBN-10 valido diventa ISBN-13, così due scritture
 * dello stesso libro risultano uguali. Restituisce `valid: false` se il controllo non torna.
 */
export function normalizeIsbn(raw: string): { value: string; valid: boolean } {
  const code = cleanIsbn(raw)
  if (isValidIsbn13(code)) return { value: code, valid: true }
  if (isValidIsbn10(code)) return { value: isbn10to13(code), valid: true }
  return { value: code, valid: false }
}

/** Codice a barre italiano che non è un ISBN: lo hanno i libri dei club (Euroclub, Mondolibri…). */
export const isClubCode = (code: string) => /^8[0-3]/.test(code) && isValidIsbn13(code)

/** 9788845292613 → 978-88-452-9261-3 (raggruppamento semplice per la lettura). */
export function formatIsbn(code: string): string {
  if (/^\d{13}$/.test(code)) return `${code.slice(0, 3)}-${code.slice(3, 5)}-${code.slice(5, 8)}-${code.slice(8, 12)}-${code.slice(12)}`
  return code
}
