import { afterEach, describe, expect, it, vi } from 'vitest'
import { isbn13to10 } from './isbn'
import { lookupIsbn } from './isbnLookup'
import { parseSbn } from './sbn'

afterEach(() => vi.unstubAllGlobals())
const json = (body: unknown) => ({ ok: true, json: async () => body })

describe('schede SBN', () => {
  it('pulisce titolo, autore, editore e anno', () => {
    expect(parseSbn({ title: "L' enigma della camera 622 / Joël Dicker", author: 'Dicker, Joël', published: 'Milano : La nave di Teseo, 2020', type: 'Testo a stampa' })).toMatchObject({ title: "L'enigma della camera 622", author: 'Joël Dicker', publisher: 'La nave di Teseo', year: 2020 })
    expect(parseSbn({ title: "Mucchio d'ossa / Stephen King", author: 'King, Stephen <1947-    >', published: '\\Milano! : Sperling paperback, 2009' })).toMatchObject({ title: "Mucchio d'ossa", author: 'Stephen King', publisher: 'Sperling paperback', year: 2009 })
    expect(parseSbn({ title: '[2]: La chiamata dei tre / Stephen King' })).toMatchObject({ title: 'La chiamata dei tre', author: 'Stephen King' })
    expect(parseSbn({ title: 'Young Sherlock Holmes : nube mortale / Andrew Lane' })).toMatchObject({ title: 'Young Sherlock Holmes', fullTitle: 'Young Sherlock Holmes. Nube mortale' })
    expect(parseSbn({ title: 'Non perdiamoci di vista : romanzo / Federica Bosco' })!.fullTitle).toBe('Non perdiamoci di vista')
    expect(parseSbn({ title: '1984 / George Orwell' })!.title).toBe('1984')
  })
  it('scarta gli audiolibri', () => {
    expect(parseSbn({ title: 'Seta / Baricco', type: 'Registrazione sonora non musicale' })).toBeNull()
  })
})

describe('libro dal codice', () => {
  it('prova anche il vecchio codice a 10 cifre', async () => {
    expect(isbn13to10('9788882742171')).toBe('8882742172')
    vi.stubGlobal('fetch', async (url: string) => json({ books: url.includes('isbn=8882742172') ? [{ title: "Mucchio d'ossa / King", author: 'King, Stephen' }] : [], docs: [] }))
    expect(await lookupIsbn('9788882742171')).toMatchObject({ status: 'ok', book: { title: "Mucchio d'ossa", author: 'Stephen King' } })
  })
  it('distingue «non c’è» da «non risponde»', async () => {
    vi.stubGlobal('fetch', async () => json({ books: [], docs: [] }))
    expect((await lookupIsbn('9788882742171')).status).toBe('none')
    vi.stubGlobal('fetch', async () => Promise.reject(new TypeError('rete')))
    expect((await lookupIsbn('9788882742171')).status).toBe('offline')
  })
})
