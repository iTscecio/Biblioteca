import { afterEach, describe, expect, it, vi } from 'vitest'
import { bookDetails, detailsGenre, deweyGenre, parsePages } from './genre'
import { isClubCode } from './isbn'
import { coverLines } from './shelf/cover'
import type { TextLine } from './shelf/lines'

afterEach(() => vi.unstubAllGlobals())

describe('genere dal catalogo', () => {
  it('traduce la classificazione di biblioteca', () => {
    const cases: [string, string][] = [
      ['853.92 (21.) NARRATIVA ITALIANA, 2000-', 'Narrativa'],
      ['891.7342 (21.) NARRATIVA RUSSA', 'Narrativa'],
      ['851.912 (21.) POESIA ITALIANA', 'Poesia'],
      ['530 (23.) FISICA', 'Scienza'],
      ['909 (23.) STORIA MONDIALE', 'Storia'],
      ['641.5 (20.) CULINARIA641.5 (21.) CUCINA', 'Cucina'],
      ['741.5945 (21.) FUMETTI. Italia', 'Fumetti'],
      ['158.1 (23.) PSICOLOGIA APPLICATA', 'Saggistica'],
      ['914.5 (21.) ITALIA. GEOGRAFIA E VIAGGI', 'Viaggi'],
    ]
    for (const [raw, g] of cases) expect(deweyGenre(raw)).toBe(g)
  })
  it('usa collana e descrizione, e non inventa', () => {
    expect(detailsGenre({ series: 'La biblioteca di Repubblica. Le strade del giallo ; 23' })).toBe('Gialli')
    expect(detailsGenre({ size: '311 p. : fumetti ; 27 cm' })).toBe('Fumetti')
    expect(detailsGenre({ series: 'Gli struzzi', size: '140 p.' })).toBeUndefined()
  })
  it('legge le pagine', () => {
    expect(parsePages('XII,140 p. ; 20 cm')).toBe(140)
    expect(parsePages('296 pagg. : 21 cm.')).toBe(296)
    expect(parsePages('442 p; 22cm')).toBe(442)
    expect(parsePages('1 v. ; 19 cm')).toBeUndefined()
    expect(parsePages('[13] carte : cartone, ill. ; 19 cm')).toBeUndefined()
  })
  it('se l’edizione non ha il genere lo prende da un’altra dello stesso libro, ma non le pagine', async () => {
    const full: Record<string, object> = { AAAAAAAA1: { size: '300 p.' }, BBBBBBBB2: { dewey: '500 SCIENZA', size: '99 p.' }, CCCCCCCC3: { dewey: '813.6 NARRATIVA AMERICANA', size: '313 p.' } }
    const books = [
      { id: 'BBBBBBBB2', title: 'Altro libro / John Grisham', author: 'Grisham, John' },
      { id: 'CCCCCCCC3', title: 'La lista del giudice / John Grisham', author: 'Grisham, John' },
    ]
    vi.stubGlobal('fetch', async (url: string) => ({ ok: true, json: async () => full[new URL(url).searchParams.get('id') ?? ''] ?? { books } }))
    expect(await bookDetails({ title: 'La lista del giudice', author: 'John Grisham', sbnId: 'AAAAAAAA1' })).toEqual({ genre: 'Narrativa', pages: 300 })
  })
})

describe('libri dei club', () => {
  it('riconosce il codice, non gli ISBN né i codici sbagliati', () => {
    expect(isClubCode('8022264121538')).toBe(true)
    expect(isClubCode('8022264121539')).toBe(false)
    expect(isClubCode('9788806236083')).toBe(false)
  })
  it('della copertina tiene le scritte grandi, dall’alto in basso', () => {
    const l = (text: string, cy: number, h: number): TextLine => ({ text, cy, h, cx: 0, ux: 1, uy: 0, len: 100, conf: 0.9 })
    expect(coverLines([l('MUCCHIO', 300, 60), l('STEPHEN KING', 100, 80), l("D'OSSA", 380, 60), l('il nuovo capolavoro del brivido', 500, 12), l('EUROCLUB EDITORE', 600, 70)])).toContain('STEPHEN KING')
    expect(coverLines([l('MUCCHIO', 300, 60), l('STEPHEN KING', 100, 80), l('il nuovo capolavoro', 500, 12)])).toEqual(['STEPHEN KING', 'MUCCHIO'])
  })
})
