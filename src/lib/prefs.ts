/** Preferenze leggere dell'app (vista e ordine della libreria). Mai dati importanti: quelli stanno in IndexedDB. */
export function getPref<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(`biblioteca.${key}`)
    return v && (allowed as readonly string[]).includes(v) ? (v as T) : fallback
  } catch {
    return fallback
  }
}

export function setPref(key: string, value: string): void {
  try {
    localStorage.setItem(`biblioteca.${key}`, value)
  } catch {
    // Spazio pieno o navigazione privata: pazienza, si userà il valore predefinito.
  }
}

/** Preferenza a forma di oggetto (es. l'ultimo vano fotografato). */
export function getJsonPref<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(`biblioteca.${key}`)
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}

export function setJsonPref(key: string, value: unknown): void {
  setPref(key, JSON.stringify(value))
}
