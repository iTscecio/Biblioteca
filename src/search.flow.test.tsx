import { beforeEach, describe, expect, it } from 'vitest'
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

describe('sezione Cerca', () => {
  it('filtra mentre scrivi, combina i gettoni e trova nelle note', async () => {
    await addBook({ title: 'Wonder', author: 'R. J. Palacio', genre: 'Ragazzi', ageMin: 10, ageMax: 14 })
    await addBook({ title: 'Matilde', author: 'Roald Dahl', genre: 'Ragazzi', ageMin: 7, ageMax: 9, notes: 'Prestato a Marco' })
    await addBook({ title: 'Seta', author: 'Alessandro Baricco', genre: 'Narrativa' })
    renderAt('/cerca')
    const input = await screen.findByRole('searchbox', { name: 'Cerca nella libreria' })

    fireEvent.click(within(screen.getByRole('group', { name: 'Genere' })).getByRole('button', { name: 'Ragazzi' }))
    expect(await screen.findByText('2 risultati')).toBeInTheDocument()
    fireEvent.click(within(screen.getByRole('group', { name: 'Fascia d’età' })).getByRole('button', { name: '10–14' }))
    expect(await screen.findByText('1 risultato')).toBeInTheDocument()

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
    fireEvent.click(within(await screen.findByRole('group', { name: 'Genere' })).getByRole('button', { name: 'Ragazzi' }))
    fireEvent.click(await screen.findByRole('button', { name: /Salva questi filtri/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Salva questi filtri' })
    fireEvent.change(within(sheet).getByLabelText('Nome'), { target: { value: 'Per i ragazzi' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Salva' }))
    await waitFor(async () => expect(await db.savedFilters.count()).toBe(1))

    fireEvent.click(screen.getByRole('button', { name: 'Azzera' }))
    fireEvent.click(await screen.findByRole('button', { name: /^Per i ragazzi/ }))
    expect(await screen.findByText('1 risultato')).toBeInTheDocument()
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
    expect(screen.getByRole('link', { name: 'Novecento, Alessandro Baricco' })).toHaveClass('is-found')
    // La vista scelta dall'utente non cambia
    expect(localStorage.getItem('biblioteca.lib.view')).toBe('elenco')
  })
})
