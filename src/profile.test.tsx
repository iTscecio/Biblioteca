import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { App } from './App'
import { ToastProvider } from './components/Toast'
import { db } from './db/db'
import { addBook } from './db/books'
import { duplicateGroups, keepAsCopies, mergeDuplicates } from './db/duplicates'
import { addRoom, addUnit } from './db/structure'
import type { Book } from './db/types'
import { booksCsvText } from './lib/csv'
import { libraryStats } from './lib/stats'

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <App />
      </ToastProvider>
    </MemoryRouter>,
  )

beforeEach(async () => {
  localStorage.clear()
  await db.delete()
  await db.open()
})

const mk = (o: Partial<Book>): Book => ({ id: o.title!, title: '', author: 'Autore', copies: 1, createdAt: 0, updatedAt: 0, ...o })
const groups = async () => duplicateGroups(await db.books.toArray())

describe('controllo doppioni', () => {
  it('trova stesso ISBN o stesso titolo e autore, non gli esempi né i titoli simili', () => {
    const found = duplicateGroups([
      mk({ id: '1', title: 'Matilde' }),
      mk({ id: '2', title: 'MATILDE!', genre: 'Ragazzi' }),
      mk({ id: '3', title: 'Matilda' }),
      mk({ id: '4', title: 'Seta', isbn: '9788882742171' }),
      mk({ id: '5', title: 'Seta (tascabile)', isbn: '9788882742171' }),
      mk({ id: '6', title: 'Matilde', sample: true }),
    ])
    expect(found.map((g) => [g.why, g.books.map((b) => b.id)])).toEqual([
      ['stesso ISBN', ['4', '5']],
      ['stesso titolo e autore', ['2', '1']],
    ])
  })

  it('unendo completa la scheda scelta senza cambiare quello che c’è', async () => {
    const a = await addBook({ title: 'Matilde', author: 'Roald Dahl', genre: 'Ragazzi', notes: 'Regalo', unitId: 'u', cell: 'B2', coverId: 'c1' })
    const b = await addBook({ title: 'Matilde', author: 'Roald Dahl', genre: 'Classici', notes: 'Firmato', pages: 240, unitId: 'x', cell: 'A1', slot: 3, coverId: 'c2', copies: 2 })
    await db.covers.bulkAdd(['c1', 'c2'].map((id) => ({ id, blob: new Blob(['x']), createdAt: 1 })))
    await mergeDuplicates(a, [a, b])
    const [only, ...rest] = await db.books.toArray()
    expect(rest).toHaveLength(0)
    expect(only).toMatchObject({ id: a, genre: 'Ragazzi', pages: 240, unitId: 'u', cell: 'B2', notes: 'Regalo\nFirmato', coverId: 'c1', copies: 2 })
    expect(only.slot).toBeUndefined()
    expect(await db.covers.toCollection().primaryKeys()).toEqual(['c1'])
  })

  it('la copertina presa dall’altra scheda non si cancella', async () => {
    const a = await addBook({ title: 'Momo', author: 'Michael Ende' })
    const b = await addBook({ title: 'Momo', author: 'Michael Ende', coverId: 'c' })
    await db.covers.add({ id: 'c', blob: new Blob(['x']), createdAt: 1 })
    await mergeDuplicates(a, [a, b])
    expect((await db.books.get(a))!.coverId).toBe('c')
    expect(await db.covers.count()).toBe(1)
  })

  it('le copie vere non tornano, e un terzo inserimento non le fa unire tra loro', async () => {
    const add = () => addBook({ title: 'Momo', author: 'Michael Ende' })
    const [a, b] = [await add(), await add()]
    await keepAsCopies([a, b])
    expect(await groups()).toHaveLength(0)
    const c = await add()
    const [g] = await groups()
    expect(g.books).toHaveLength(2)
    expect(g.books.map((x) => x.id)).toContain(c)
    await mergeDuplicates(c, g.books.map((x) => x.id))
    expect(await db.books.count()).toBe(2)
    expect(await groups()).toHaveLength(0)
  })

  it('dalla schermata: chiede conferma, unisce e poi non resta niente', async () => {
    await addBook({ title: 'Momo', author: 'Michael Ende', genre: 'Ragazzi' })
    await addBook({ title: 'Momo', author: 'Michael Ende', pages: 300, year: 1973 })
    renderAt('/doppioni')
    const card = await screen.findByRole('region', { name: 'Momo' })
    fireEvent.click(within(card).getByRole('radio', { name: /Ragazzi/ }))
    expect(within(card).getByText('Unendo si aggiunge: anno e pagine.')).toBeInTheDocument()
    fireEvent.click(within(card).getByRole('button', { name: 'Unisci in uno' }))
    expect(await db.books.count()).toBe(2)
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Unisci in uno' }))
    expect(await screen.findByText('Nessun libro risulta inserito due volte.')).toBeInTheDocument()
    await waitFor(async () => expect(await db.books.toArray()).toMatchObject([{ genre: 'Ragazzi', pages: 300, year: 1973 }]))
  })
})

describe('statistiche', () => {
  it('conta letture, generi, età e posizioni', () => {
    const room = { id: 'r', name: 'Soggiorno', order: 0 }
    const unit = { id: 'u', roomId: 'r', name: 'Libreria', kind: 'ante' as const, cols: 2, rows: 3, order: 0 }
    const s = libraryStats(
      [
        mk({ title: 'A', genre: 'Gialli', readingStatus: 'letto', ageMin: 18, unitId: 'u', copies: 3 }),
        mk({ title: 'B', genre: 'gialli', ageMin: 7, ageMax: 10, unitId: 'u' }),
        mk({ title: 'C', author: 'Altro', ageMax: 3, unitId: 'tolto' }),
        mk({ title: 'D' }),
      ],
      [unit],
      [room],
    )
    expect(s).toMatchObject({ total: 4, read: 1, unset: 3, genres: [{ name: 'Gialli', n: 2 }], noGenre: 2, noAge: 1, unplaced: 2 })
    expect(s.authors[0]).toEqual({ name: 'Autore', n: 3 })
    expect(s.ages.map((a) => a.n)).toEqual([1, 0, 1, 0, 0, 1])
    expect(s.places[0]).toMatchObject({ name: 'Soggiorno', n: 2 })
  })

  it('la schermata si apre anche senza libri', async () => {
    renderAt('/statistiche')
    expect(await screen.findByText(/Aggiungi il primo libro/)).toBeInTheDocument()
  })
})

describe('elenco per Excel', () => {
  it('una riga per libro, con ISBN come testo, posizione e caratteri speciali', async () => {
    const roomId = await addRoom('Soggiorno')
    const unitId = await addUnit({ roomId, name: 'Libreria', kind: 'ante', cols: 2, rows: 3 })
    await addBook({ title: 'Perché; "no"', author: 'Zoë', isbn: '9788882742171', unitId, cell: 'B2', notes: 'riga 1\nriga 2' })
    await addBook({ title: '=1+1', author: 'Abc' })
    const text = booksCsvText(await db.books.toArray(), await db.units.toArray(), await db.rooms.toArray())
    const lines = text.split('\r\n')
    expect(text.charCodeAt(0)).toBe(0xfeff)
    expect(lines).toHaveLength(4)
    expect(text).toContain("'=1+1;Abc;")
    expect(text).toContain('"Perché; ""no""";Zoë;;;;;978-88-827-4217-1;;;;1;Soggiorno;Libreria;B2;;riga 1 riga 2;')
  })
})
