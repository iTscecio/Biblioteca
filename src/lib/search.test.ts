import { describe, expect, it } from 'vitest'
import { describeFilters, editDistance, searchBooks, toggleFilter, upgradeFilters } from './search'
import type { Book, Unit } from '../db/types'

let n = 0
const mk = (o: Partial<Book>): Book => ({ id: `b${n++}`, title: '', author: '', copies: 1, createdAt: n, updatedAt: 0, ...o })

const books = [
  mk({ title: 'Le città invisibili', author: 'Italo Calvino', genre: 'Narrativa', publisher: 'Einaudi', ageMin: 18 }),
  mk({ title: 'Il barone rampante', author: 'Italo Calvino', genre: 'Narrativa', ageMin: 14 }),
  mk({ title: 'Wonder', author: 'R. J. Palacio', genre: 'Ragazzi', ageMin: 10, ageMax: 14, readingStatus: 'da-leggere', isbn: '9788809000001' }),
  mk({ title: 'Diario di una schiappa', author: 'Jeff Kinney', genre: 'Ragazzi', ageMin: 9, ageMax: 12, notes: 'Prestato a Marco a ottobre', unitId: 'u1', cell: 'A1' }),
  mk({ title: 'Matilde', author: 'Roald Dahl', genre: 'Ragazzi', ageMin: 7, ageMax: 9, readingStatus: 'letto' }),
]
const units: Unit[] = [{ id: 'u1', roomId: 'r1', name: 'Libreria', kind: 'ante', cols: 2, rows: 3, order: 1 }]
const titles = (r: ReturnType<typeof searchBooks>) => r.results.map((x) => x.book.title)

describe('ricerca', () => {
  it('ignora maiuscole e accenti e cerca in titolo, autore, editore e ISBN', () => {
    expect(titles(searchBooks(books, 'CITTA', {}))).toEqual(['Le città invisibili'])
    expect(titles(searchBooks(books, 'calvino', {}))).toEqual(['Il barone rampante', 'Le città invisibili'])
    expect(titles(searchBooks(books, 'einaudi', {}))).toEqual(['Le città invisibili'])
    expect(titles(searchBooks(books, '978-88-09', {}))).toEqual(['Wonder'])
  })

  it('cerca nelle note e restituisce il pezzetto da evidenziare (IMPR-009)', () => {
    const r = searchBooks(books, 'marco', {})
    expect(titles(r)).toEqual(['Diario di una schiappa'])
    expect(r.results[0].note).toEqual(['Prestato a ', 'Marco', ' a ottobre'])
  })

  it('tollera gli errori di battitura e lo dice (IMPR-010)', () => {
    const r = searchBooks(books, 'Calvno', {})
    expect(titles(r)).toHaveLength(2)
    expect(r.correctedTo).toBe('Calvino')
    expect(searchBooks(books, 'calvino', {}).correctedTo).toBeUndefined()
    expect(searchBooks(books, 'xyz', {}).results).toHaveLength(0)
  })

  it('combina i filtri; la fascia d’età funziona per intervallo', () => {
    expect(titles(searchBooks(books, '', { genre: ['Ragazzi'], age: ['10-14'] }))).toEqual(['Diario di una schiappa', 'Wonder'])
    expect(titles(searchBooks(books, '', { genre: ['Ragazzi'], age: ['10-14'], status: ['da-leggere'] }))).toEqual(['Wonder'])
    expect(titles(searchBooks(books, '', { age: ['adulti'] }))).toEqual(['Il barone rampante', 'Le città invisibili'])
  })

  it('filtra per stanza o per libri senza posizione', () => {
    expect(titles(searchBooks(books, '', { place: [{ roomId: 'r1' }] }, units))).toEqual(['Diario di una schiappa'])
    expect(searchBooks(books, '', { place: [{ unplaced: true }] }, units).results).toHaveLength(4)
  })

  it('più scelte insieme: una o l’altra nel gruppo, tutte tra gruppi (IMPR-032)', () => {
    expect(searchBooks(books, '', { genre: ['Ragazzi', 'Narrativa'] }).results).toHaveLength(5)
    expect(titles(searchBooks(books, '', { genre: ['Ragazzi'], age: ['7-9', 'adulti'] }))).toEqual(['Diario di una schiappa', 'Matilde'])
    expect(searchBooks(books, '', { place: [{ roomId: 'r1' }, { unplaced: true }] }, units).results).toHaveLength(5)
    const f = toggleFilter(toggleFilter({}, 'genre', 'Gialli'), 'genre', 'Fantasy')
    expect(describeFilters('', f, [], {})).toBe('Gialli o Fantasy')
    expect(toggleFilter(toggleFilter(f, 'genre', 'Gialli'), 'genre', 'Fantasy')).toEqual({})
  })

  it('i filtri salvati prima della 0.7.3 valgono ancora', () => {
    expect(upgradeFilters({ genre: 'Ragazzi', age: '10-14', place: { roomId: 'r1' }, status: undefined })).toEqual({ genre: ['Ragazzi'], age: ['10-14'], place: [{ roomId: 'r1' }] })
    expect(upgradeFilters({ genre: ['Ragazzi'] })).toEqual({ genre: ['Ragazzi'] })
  })

  it('distanza di modifica', () => {
    expect(editDistance('calvno', 'calvino')).toBe(1)
    expect(editDistance('principe', 'prinicpe')).toBe(2)
  })
})
