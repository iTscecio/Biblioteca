import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { App } from './App'
import { ToastProvider } from './components/Toast'
import { db } from './db/db'
import { addBook } from './db/books'
import { addRoom, addUnit } from './db/structure'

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
  sessionStorage.clear()
  await db.delete()
  await db.open()
})

afterEach(() => vi.unstubAllGlobals())

const openFilters = async () => {
  fireEvent.click(await screen.findByRole('button', { name: /^Filtri/ }))
  return within(await screen.findByRole('dialog', { name: 'Filtri' }))
}
const choose = (sheet: Awaited<ReturnType<typeof openFilters>>, group: string, name: string) => fireEvent.click(within(sheet.getByRole('group', { name: group })).getByRole('button', { name }))

describe('sezione Cerca', () => {
  it('filtra mentre scrivi, combina i gettoni e trova nelle note', async () => {
    await addBook({ title: 'Wonder', author: 'R. J. Palacio', genre: 'Ragazzi', ageMin: 10, ageMax: 14 })
    await addBook({ title: 'Matilde', author: 'Roald Dahl', genre: 'Ragazzi', ageMin: 7, ageMax: 9, notes: 'Prestato a Marco' })
    await addBook({ title: 'Seta', author: 'Alessandro Baricco', genre: 'Narrativa' })
    renderAt('/cerca')
    const input = await screen.findByRole('searchbox', { name: 'Cerca nella libreria' })

    const sheet = await openFilters()
    choose(sheet, 'Genere', 'Ragazzi')
    expect(await screen.findByText('2 libri')).toBeInTheDocument()
    choose(sheet, 'Genere', 'Narrativa')
    expect(await screen.findByText('3 libri')).toBeInTheDocument()
    choose(sheet, 'Età', '10–14')
    expect(await screen.findByText('1 libro')).toBeInTheDocument()
    fireEvent.click(sheet.getByRole('button', { name: 'Mostra 1 libro' }))
    fireEvent.click(screen.getByRole('button', { name: 'Togli il filtro «10–14 anni»' }))
    expect(await screen.findByText('3 libri')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Azzera' }))
    fireEvent.change(input, { target: { value: 'marco' } })
    expect(await screen.findByText('Marco', { selector: 'mark' })).toBeInTheDocument()

    fireEvent.change(input, { target: { value: 'Barico' } })
    expect(await screen.findByText('Risultati anche per «Baricco»')).toBeInTheDocument()
  })

  it('salva un filtro e lo richiama', async () => {
    await addBook({ title: 'Wonder', author: 'R. J. Palacio', genre: 'Ragazzi', ageMin: 10, ageMax: 14 })
    await addBook({ title: 'Seta', author: 'Alessandro Baricco', genre: 'Narrativa' })
    renderAt('/cerca')
    const filters = await openFilters()
    choose(filters, 'Genere', 'Ragazzi')
    fireEvent.click(filters.getByRole('button', { name: /Salva questi filtri/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Salva questi filtri' })
    fireEvent.change(within(sheet).getByLabelText('Nome'), { target: { value: 'Per i ragazzi' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Salva' }))
    await waitFor(async () => expect(await db.savedFilters.count()).toBe(1))

    fireEvent.click(screen.getByRole('button', { name: 'Azzera' }))
    fireEvent.click(await screen.findByRole('button', { name: /^Per i ragazzi/ }))
    expect(await screen.findByText('1 libro')).toBeInTheDocument()
  })
})

describe('cerca con il codice a barre (IMPR-031)', () => {
  const ask = async (code: string) => {
    renderAt('/cerca')
    fireEvent.click(await screen.findByRole('button', { name: 'Cerca con il codice a barre' }))
    const sheet = await screen.findByRole('dialog', { name: 'Ce l’ho già?' })
    fireEvent.change(within(sheet).getByLabelText('Oppure scrivi il codice'), { target: { value: code } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Cerca' }))
  }
  const catalog = () =>
    vi.stubGlobal('fetch', async (url: string) => ({
      ok: true,
      json: async () => (url.includes('id=') ? { dewey: '853.92 NARRATIVA ITALIANA', size: '238 p.' } : { books: [{ id: 'PAR1244199', title: 'Accendimi / x', author: 'Presta, Marco', published: 'Torino : Einaudi, 2017', type: 'Testo a stampa' }] }),
    }))

  it('se c’è lo dice anche senza internet, con la posizione', async () => {
    vi.stubGlobal('fetch', async () => Promise.reject(new TypeError('rete')))
    const roomId = await addRoom('Soggiorno')
    const unitId = await addUnit({ roomId, name: 'Libreria', kind: 'ante', cols: 2, rows: 3 })
    await addBook({ title: 'Accendimi', author: 'Marco Presta', isbn: '9788806236083', unitId, cell: 'A1' })
    await ask('978-88-06-23608-3')
    const found = await screen.findByRole('dialog', { name: 'Sì, ce l’hai' })
    expect(within(found).getByText('Soggiorno · Libreria · vano A1')).toBeInTheDocument()
    fireEvent.click(within(found).getByRole('button', { name: 'Mostrami dov’è' }))
    expect(await screen.findByText('Accendimi', { selector: '.found-banner b' })).toBeInTheDocument()
  })

  it('riconosce lo stesso titolo in un’altra edizione', async () => {
    catalog()
    await addBook({ title: 'Accendimi', author: 'Marco Presta', isbn: '9788882742171' })
    await ask('9788806236083')
    expect(within(await screen.findByRole('dialog', { name: 'Sì, ce l’hai' })).getByText(/altra edizione/)).toBeInTheDocument()
  })

  it('se non c’è apre la scheda già compilata, senza salvare niente', async () => {
    catalog()
    await addBook({ title: 'Seta', author: 'Alessandro Baricco' })
    await ask('9788806236083')
    const sheet = await screen.findByRole('dialog', { name: 'No, non ce l’hai' })
    await within(sheet).findByText(/238 pagine/)
    fireEvent.click(within(sheet).getByRole('button', { name: 'Aggiungilo' }))
    expect(await screen.findByDisplayValue('Accendimi')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Marco Presta')).toBeInTheDocument()
    expect(screen.getByDisplayValue('978-88-062-3608-3')).toBeInTheDocument()
    expect(await db.books.count()).toBe(1)
  })

  it('senza internet non dice «non ce l’hai»', async () => {
    vi.stubGlobal('fetch', async () => Promise.reject(new TypeError('rete')))
    await addBook({ title: 'Seta', author: 'Alessandro Baricco' })
    await ask('9788806236083')
    expect(await screen.findByRole('dialog', { name: 'Non sono sicuro' })).toBeInTheDocument()
  })
})

describe('Mostrami dov’è', () => {
  it('apre gli scaffali e illumina il dorso del libro', async () => {
    const roomId = await addRoom('Soggiorno')
    const unitId = await addUnit({ roomId, name: 'Libreria a due ante', kind: 'ante', cols: 2, rows: 3 })
    const id = await addBook({ title: 'Novecento', author: 'Alessandro Baricco', unitId, cell: 'A1' })
    localStorage.setItem('biblioteca.lib.view', 'elenco')
    renderAt(`/libreria?trova=${id}`)
    await screen.findByText('Novecento', { selector: '.found-banner b' })
    expect(document.querySelector('.found-banner')?.textContent).toContain('Soggiorno · Libreria a due ante · vano A1')
    expect(document.getElementById(`spine-${id}`)).toHaveClass('is-found')
    // La vista scelta dall'utente non cambia
    expect(localStorage.getItem('biblioteca.lib.view')).toBe('elenco')
  })
})
