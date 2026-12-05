import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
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
  it('mostra le 5 sezioni nella barra in basso', () => {
    renderAt('/')
    const nav = screen.getByRole('navigation', { name: 'Navigazione principale' })
    const labels = Array.from(nav.querySelectorAll('a')).map((a) => a.textContent)
    expect(labels).toEqual(['Home', 'Libreria', 'Aggiungi', 'Cerca', 'Profilo'])
  })

  it('apre ogni sezione toccando la sua scheda', () => {
    renderAt('/')
    const nav = screen.getByRole('navigation', { name: 'Navigazione principale' })
    const go = (name: string) => fireEvent.click(Array.from(nav.querySelectorAll('a')).find((a) => a.textContent === name)!)

    go('Libreria')
    expect(screen.getByRole('heading', { level: 1, name: 'Libreria' })).toBeInTheDocument()
    go('Aggiungi')
    expect(screen.getByRole('heading', { level: 1, name: 'Aggiungi libri' })).toBeInTheDocument()
    go('Cerca')
    expect(screen.getByRole('heading', { level: 1, name: 'Cerca' })).toBeInTheDocument()
    go('Profilo')
    expect(screen.getByRole('heading', { level: 1, name: 'Profilo' })).toBeInTheDocument()
    go('Home')
    expect(screen.getByRole('heading', { level: 1, name: 'La tua biblioteca' })).toBeInTheDocument()
  })

  it('segna come attiva la sezione aperta', () => {
    renderAt('/cerca')
    const active = document.querySelector('.tabbar__item.is-active')
    expect(active?.textContent).toBe('Cerca')
  })

  it('riporta alla Home un indirizzo sconosciuto', () => {
    renderAt('/non-esiste')
    expect(screen.getByRole('heading', { level: 1, name: 'La tua biblioteca' })).toBeInTheDocument()
  })

  it('dalla Home si apre il modulo per aggiungere un libro', () => {
    renderAt('/')
    fireEvent.click(screen.getByRole('link', { name: /Aggiungi un libro a mano/ }))
    expect(screen.getByRole('heading', { level: 1, name: 'Nuovo libro' })).toBeInTheDocument()
  })

  it('il modulo non mostra la barra in basso', () => {
    renderAt('/libro/nuovo')
    expect(screen.queryByRole('navigation', { name: 'Navigazione principale' })).toBeNull()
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
