import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { App } from './App'
import { greeting } from './lib/greeting'

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

describe('navigazione', () => {
  it('mostra le quattro sezioni nella schermata principale, senza barra in basso', () => {
    renderAt('/')
    const links = within(screen.getByRole('navigation', { name: 'Sezioni' })).getAllByRole('link')
    expect(links.map((a) => a.querySelector('.tile__title')?.textContent)).toEqual(['Libreria', 'Aggiungi', 'Cerca', 'Profilo'])
  })

  it('apre ogni sezione dal suo rettangolo e torna indietro', async () => {
    renderAt('/')
    for (const [tile, title] of [
      ['Libreria', 'Libreria'],
      ['Aggiungi', 'Aggiungi un libro'],
      ['Cerca', 'Cerca'],
      ['Profilo', 'Profilo'],
    ]) {
      fireEvent.click(within(screen.getByRole('navigation', { name: 'Sezioni' })).getByRole('link', { name: new RegExp(`^${tile}`) }))
      expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Torna alla schermata principale' }))
      expect(await screen.findByRole('heading', { level: 1, name: 'La tua biblioteca' })).toBeInTheDocument()
    }
  })

  it('riporta alla Home un indirizzo sconosciuto', () => {
    renderAt('/non-esiste')
    expect(screen.getByRole('heading', { level: 1, name: 'La tua biblioteca' })).toBeInTheDocument()
  })
})

describe('saluto', () => {
  it('cambia con l’ora del giorno', () => {
    expect(greeting(8)).toBe('Buongiorno')
    expect(greeting(15)).toBe('Buon pomeriggio')
    expect(greeting(21)).toBe('Buonasera')
    expect(greeting(2)).toBe('Buonasera')
  })
})
