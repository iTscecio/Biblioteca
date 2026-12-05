import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { App } from './App'
import { ToastProvider } from './components/Toast'
import { db } from './db/db'
import { addBook } from './db/books'
import { addRoom, addUnit } from './db/structure'

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <App />
      </ToastProvider>
    </MemoryRouter>,
  )
}

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('inserimento manuale', () => {
  it('non salva senza titolo e autore', async () => {
    renderAt('/libro/nuovo')
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi alla libreria' }))
    expect(await screen.findByText('Scrivi il titolo')).toBeInTheDocument()
    expect(screen.getByText('Scrivi l’autore')).toBeInTheDocument()
    expect(await db.books.count()).toBe(0)
  })

  it('salva un libro e apre la sua scheda', async () => {
    renderAt('/libro/nuovo')
    fireEvent.change(screen.getByLabelText('Titolo *'), { target: { value: 'Il barone rampante' } })
    fireEvent.change(screen.getByLabelText('Autore *'), { target: { value: 'Italo Calvino' } })
    fireEvent.click(screen.getByRole('button', { name: 'Letto' }))
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi alla libreria' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Il barone rampante' })).toBeInTheDocument()
    const saved = await db.books.toArray()
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({ title: 'Il barone rampante', author: 'Italo Calvino', readingStatus: 'letto' })
  })

  it('avvisa se il libro c’è già e permette di aggiungere una copia', async () => {
    await addBook({ title: 'Momo', author: 'Michael Ende' })
    renderAt('/libro/nuovo')
    fireEvent.change(screen.getByLabelText('Titolo *'), { target: { value: 'momo' } })
    fireEvent.change(screen.getByLabelText('Autore *'), { target: { value: 'Michael Ende' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi alla libreria' }))
    const sheet = await screen.findByRole('dialog', { name: 'È già in libreria?' })
    fireEvent.click(within(sheet).getByRole('button', { name: '+1 copia' }))
    await waitFor(async () => expect((await db.books.toArray())[0].copies).toBe(2))
    expect(await db.books.count()).toBe(1)
  })
})

describe('scheda del libro', () => {
  it('elimina solo dopo la conferma', async () => {
    const id = await addBook({ title: 'Seta', author: 'Alessandro Baricco' })
    renderAt(`/libro/${id}`)
    fireEvent.click(await screen.findByRole('button', { name: /Rimuovi dalla libreria/ }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Rimuovere questo libro?' })
    expect(await db.books.count()).toBe(1)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sì, rimuovi il libro' }))
    await waitFor(async () => expect(await db.books.count()).toBe(0))
  })

  it('mostra la posizione nella libreria', async () => {
    const roomId = await addRoom('Soggiorno')
    const unitId = await addUnit({ roomId, name: 'Libreria a due ante', kind: 'ante', cols: 2, rows: 3 })
    const id = await addBook({ title: 'Novecento', author: 'Alessandro Baricco', unitId, cell: 'B2' })
    renderAt(`/libro/${id}`)
    expect(await screen.findByText('Soggiorno · Libreria a due ante · vano B2')).toBeInTheDocument()
  })
})

describe('struttura della libreria', () => {
  it('aggiunge una mensola alla stanza', async () => {
    await addRoom('Studio')
    renderAt('/struttura')
    fireEvent.click(await screen.findByRole('button', { name: /Aggiungi un mobile o una mensola/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Nuovo mobile' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Mensola' }))
    fireEvent.change(within(sheet).getByLabelText('Nome'), { target: { value: 'Mensola sopra il letto' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Aggiungi' }))
    expect(await screen.findByRole('heading', { name: 'Mensola sopra il letto' })).toBeInTheDocument()
    expect(await db.units.toArray()).toEqual([expect.objectContaining({ name: 'Mensola sopra il letto', kind: 'mensola', cols: 1, rows: 1 })])
  })

  it('chiede conferma prima di togliere ripiani con dei libri', async () => {
    const roomId = await addRoom('Soggiorno')
    const unitId = await addUnit({ roomId, name: 'Libreria', kind: 'ante', cols: 2, rows: 3 })
    await addBook({ title: 'A', author: 'B', unitId, cell: 'A3' })
    renderAt('/struttura')
    fireEvent.click(await screen.findByRole('button', { name: 'Meno ripiani' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Alcuni vani spariscono' })
    expect((await db.units.get(unitId))?.rows).toBe(3)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cambia comunque' }))
    await waitFor(async () => expect((await db.units.get(unitId))?.rows).toBe(2))
    expect((await db.books.toArray())[0].unitId).toBeUndefined()
  })
})
