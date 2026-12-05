/** Ricerche recenti (IMPR-007): al massimo 8, solo su questo iPhone. */
const KEY = 'biblioteca.recenti'
const MAX = 8

export function getRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, MAX) : []
  } catch {
    return []
  }
}

function save(list: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)))
  } catch {
    // Spazio pieno o navigazione privata: le ricerche recenti non si salvano.
  }
}

export function addRecent(q: string): string[] {
  const t = q.trim()
  if (t.length < 2) return getRecent()
  const list = [t, ...getRecent().filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, MAX)
  save(list)
  return list
}

export function removeRecent(q: string): string[] {
  const list = getRecent().filter((x) => x !== q)
  save(list)
  return list
}

export function clearRecent(): void {
  save([])
}
