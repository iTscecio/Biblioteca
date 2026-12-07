import { afterEach, describe, expect, it, vi } from 'vitest'
import { searchCatalog } from './catalog'

afterEach(() => vi.unstubAllGlobals())
const reply = (docs: unknown[]) => ({ ok: true, json: async () => ({ docs }) })

describe('ricerca nel catalogo', () => {
  it('con un errore di lettura prova altre due ricerche, non di più', async () => {
    const f = vi.fn(async (url: string) => reply(url.includes('OR') ? [{ key: 'k', title: 'The Dome', author_name: ['Stephen King'] }] : []))
    vi.stubGlobal('fetch', f)
    const r = await searchCatalog(['STEPHEN KING', 'THE DOMF'])
    expect(r.map((c) => c.title)).toEqual(['The Dome'])
    expect(f.mock.calls.length).toBeLessThanOrEqual(3)
  })
  it('se il catalogo è occupato riprova una volta', async () => {
    const f = vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValue(reply([{ key: 'k', title: 'Seta', author_name: ['Alessandro Baricco'] }]))
    vi.stubGlobal('fetch', f)
    expect(await searchCatalog(['SETA BARICCO'])).toHaveLength(1)
  })
})
