import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { App } from './App'
import { ToastProvider } from './components/Toast'
import { db } from './db/db'
import { addBook } from './db/books'
import { addRoom, addUnit } from './db/structure'
import type { Analysis } from './lib/shelf/analyze'

const cand = (title: string, author: string) => ({ key: title, title, author, authors: [author], altTitles: [] })
const box = (x0: number) => [{ x0, x1: x0 + 0.1, y0: 0.1, y1: 0.9 }]
const blob = new Blob(['x'], { type: 'image/jpeg' })

// L'analisi vera (lettore di scritte e catalogo) si prova a parte: qui una foto finta con 4 libri.
vi.mock('./lib/shelf/analyze', () => ({
  analyzeShelf: vi.fn(async (_f: Blob, opts: { onProgress?: (p: unknown) => void }) => {
    opts.onProgress?.({ step: 'spines', done: 4, total: 4, boxes: [box(0)[0], box(0.2)[0], box(0.4)[0], box(0.6)[0]] })
    const res: Analysis = {
      photo: blob,
      aspect: 1.4,
      catalogOffline: false,
      books: [
        { id: 'a', n: 1, boxes: box(0), crop: blob, read: 'IL BARONE RAMPANTE CALVINO', status: 'ok', title: 'Il barone rampante', author: 'Italo Calvino', proposals: [], copies: 2, key: 'k1' },
        { id: 'b', n: 2, boxes: box(0.2), crop: blob, read: 'SETA BARICCO', status: 'ok', title: 'Seta', author: 'Alessandro Baricco', proposals: [], copies: 1, key: 'k2' },
        { id: 'c', n: 3, boxes: box(0.4), crop: blob, read: "L'ISOLA DEL", status: 'chk', title: '', author: '', proposals: [cand("L'isola del tesoro", 'Robert Louis Stevenson'), cand("L'isola del giorno prima", 'Umberto Eco')], copies: 1 },
        { id: 'd', n: 4, boxes: box(0.6), crop: blob, read: '', status: 'non', title: '', author: '', proposals: [], copies: 1 },
      ],
    }
    return res
  }),
}))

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
  localStorage.clear()
})

describe('foto del vano', () => {
  it('scegli il vano, controlla i libri e salvali tutti lì', async () => {
    const room = await addRoom('Soggiorno')
    const unit = await addUnit({ roomId: room, name: 'Libreria a due ante', kind: 'ante', cols: 2, rows: 3 })
    await addBook({ title: 'Seta', author: 'Alessandro Baricco', unitId: unit, cell: 'A1' })

    renderAt('/foto')
    fireEvent.click(await screen.findByRole('radio', { name: /Vano A2/ }))
    expect(screen.getByRole('button', { name: /Fotografa vano A2/ })).toBeInTheDocument()

    fireEvent.change(screen.getByTestId('foto-galleria'), { target: { files: [new File(['x'], 'mensola.jpg', { type: 'image/jpeg' })] } })

    // Revisione: riconosciuto (spuntato), già in libreria (non spuntato), da verificare, non letto.
    expect(await screen.findByRole('heading', { name: 'Controlla i libri' }, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.getByText('2 copie nella foto: si salvano come 2 copie.')).toBeInTheDocument()
    expect(screen.getByText(/È già in libreria: Soggiorno · Libreria a due ante · vano A1/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Togli il libro 1' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Aggiungi il libro 2' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Ho letto «L\'ISOLA DEL»')).toBeInTheDocument()

    // Tocca il libro 3 sulla foto e scegli la seconda proposta.
    fireEvent.click(screen.getByRole('button', { name: 'Libro 3: Da verificare' }))
    const sheet = await screen.findByRole('dialog')
    fireEvent.click(within(sheet).getByRole('radio', { name: /L'isola del giorno prima/ }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Fatto' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Togli il libro 3' })).toHaveAttribute('aria-pressed', 'true'))

    // Il libro 4 non letto: si scrive a mano.
    fireEvent.click(screen.getByRole('button', { name: 'Libro 4: Non letto' }))
    const sheet4 = await screen.findByRole('dialog')
    fireEvent.change(within(sheet4).getByLabelText('Titolo'), { target: { value: 'Cuore' } })
    fireEvent.change(within(sheet4).getByLabelText('Autore'), { target: { value: 'Edmondo De Amicis' } })
    fireEvent.click(within(sheet4).getByRole('button', { name: 'Fatto' }))

    fireEvent.click(await screen.findByRole('button', { name: 'Aggiungi 3 libri' }))
    expect(await screen.findByRole('heading', { name: 'Aggiunti 3 libri' })).toBeInTheDocument()

    const all = await db.books.toArray()
    const byTitle = (t: string) => all.find((b) => b.title === t)
    expect(byTitle('Il barone rampante')).toMatchObject({ author: 'Italo Calvino', unitId: unit, cell: 'A2', copies: 2 })
    expect(byTitle("L'isola del giorno prima")).toMatchObject({ author: 'Umberto Eco', cell: 'A2' })
    expect(byTitle('Cuore')).toMatchObject({ cell: 'A2' })
    // Seta non era spuntato: resta una copia sola, nessun doppione.
    expect(all.filter((b) => b.title === 'Seta')).toHaveLength(1)
    expect(byTitle('Seta')!.copies).toBe(1)
  })
})
