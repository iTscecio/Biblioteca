import { afterEach, describe, expect, it, vi } from 'vitest'
import { CatalogError, searchCatalog } from './catalog'

afterEach(() => vi.unstubAllGlobals())
const json = (body: unknown) => ({ ok: true, json: async () => body })
const dome = { title: 'The dome / Stephen King ; traduzione di Tullio Dobner', author: 'King, Stephen <1947-    >', type: 'Testo a stampa' }
/** SBN finto: trova solo se tutte le parole sono giuste, come quello vero. */
const sbn = (url: string) => json({ books: new URL(url).searchParams.get('q')!.split(' ').every((w) => ['stephen', 'king', 'dome'].includes(w)) ? [dome] : [] })

describe('ricerca nei cataloghi', () => {
  it('trovato nelle biblioteche italiane: una sola ricerca', async () => {
    const f = vi.fn(async (url: string) => sbn(url))
    vi.stubGlobal('fetch', f)
    expect((await searchCatalog(['STEPHEN', 'KING', 'THE DOME'])).map((c) => `${c.title} / ${c.author}`)).toEqual(['The dome / Stephen King'])
    expect(f).toHaveBeenCalledTimes(1)
  })
  it('con una parola letta male riprova senza quella parola', async () => {
    const f = vi.fn(async (url: string) => (url.includes('openlibrary') ? json({ docs: [] }) : sbn(url)))
    vi.stubGlobal('fetch', f)
    expect((await searchCatalog(['OSTEPHEN KING', 'THE DOME']))[0].title).toBe('The dome')
    expect(f.mock.calls.length).toBeLessThanOrEqual(9)
  })
  it('se SBN non risponde resta Open Library', async () => {
    vi.stubGlobal('fetch', async (url: string) => (url.includes('openlibrary') ? json({ docs: [{ key: 'k', title: 'Seta', author_name: ['Alessandro Baricco'] }] }) : { ok: false }))
    expect((await searchCatalog(['SETA BARICCO']))[0].title).toBe('Seta')
  })
  it('se non risponde nessuno lo dice', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: false }))
    await expect(searchCatalog(['SETA BARICCO'])).rejects.toBeInstanceOf(CatalogError)
  }, 10_000)
})
