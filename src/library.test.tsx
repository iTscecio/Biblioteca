import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { App } from './App'
import { ToastProvider } from './components/Toast'
import { db } from './db/db'
import { addBook } from './db/books'
import { addRoom, addUnit } from './db/structure'
import { sortBooks, authorKey } from './lib/sort'
import type { Book } from './db/types'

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

const mk = (o: Partial<Book>): Book => ({ id: o.title!, title: '', author: '', copies: 1, createdAt: 0, updatedAt: 0, ...o })

describe('ordinamento', () => {
  const books = [
    mk({ title: 'Seta', author: 'Alessandro Baricco', year: 1996, createdAt: 3 }),
    mk({ title: 'Il barone rampante', author: 'Italo Calvino', year: 1957, createdAt: 1 }),
    mk({ title: 'Momo', author: 'Michael Ende', createdAt: 2 }),
  ]
  it('per ultimi inseriti, titolo, autore (cognome) e anno', () => {
    expect(sortBooks(books, 'recenti').map((b) => b.title)).toEqual(['Seta', 'Momo', 'Il barone rampante'])
    expect(sortBooks(books, 'titolo').map((b) => b.title)).toEqual(['Il barone rampante', 'Momo', 'Seta'])
    expect(sortBooks(books, 'autore').map((b) => b.title)).toEqual(['Seta', 'Il barone rampante', 'Momo'])
    expect(sortBooks(books, 'anno').map((b) => b.title)).toEqual(['Il barone rampante', 'Seta', 'Momo'])
  })
  it('usa il cognome dell’autore', () => {
    expect(authorKey('Italo Calvino')).toBe('Calvino Italo')
  })
})

describe('viste della libreria', () => {
  it('in Scaffali mostra i dorsi dentro i vani dei mobili veri', async () => {
    const roomId = await addRoom('Soggiorno')
    const unitId = await addUnit({ roomId, name: 'Libreria a due ante', kind: 'ante', cols: 2, rows: 3 })
    await addBook({ title: 'Novecento', author: 'Alessandro Baricco', unitId, cell: 'B2' })
    await addBook({ title: 'Seta', author: 'Alessandro Baricco' })
    renderAt('/libreria')
    expect(await screen.findByRole('heading', { name: 'Libreria a due ante' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Vano A1: vuoto' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Vano B2: 1 libro' }))
    expect(within(await screen.findByRole('dialog', { name: 'Vano B2' })).getByRole('link', { name: /Novecento/ })).toBeInTheDocument()
    fireEvent.click(within(screen.getByRole('group', { name: 'Stanza' })).getByRole('button', { name: 'Senza posizione' }))
    const unplaced = screen.getByRole('region', { name: 'Senza posizione' })
    fireEvent.click(within(unplaced).getByRole('button', { name: 'Senza posizione: 1 libro' }))
    expect(within(await screen.findByRole('dialog', { name: 'Senza posizione' })).getByRole('link', { name: /Seta/ })).toBeInTheDocument()
  })

  it('ricorda la vista e l’ordinamento scelti', async () => {
    await addBook({ title: 'Seta', author: 'Alessandro Baricco' })
    await addBook({ title: 'Momo', author: 'Michael Ende' })
    const first = renderAt('/libreria')
    fireEvent.click(await screen.findByRole('button', { name: 'Elenco' }))
    fireEvent.click(screen.getByRole('button', { name: /Ordina:/ }))
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Ordina per' })).getByRole('radio', { name: 'Titolo A–Z' }))
    first.unmount()

    renderAt('/libreria')
    expect(await screen.findByRole('button', { name: 'Elenco' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Ordina: Titolo A–Z' })).toBeInTheDocument()
    await screen.findAllByText('Momo')
    const titles = Array.from(document.querySelectorAll('.book-row__title')).map((n) => n.textContent)
    expect(titles).toEqual(['Momo', 'Seta'])
  })
})
