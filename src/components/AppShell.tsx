import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { TabBar } from './TabBar'
import { UpdatePrompt } from './UpdatePrompt'

function useScrollTopOnNavigate() {
  const { pathname } = useLocation()
  // Ogni schermata si apre dall'inizio, come nelle app native.
  useEffect(() => {
    window.scrollTo?.(0, 0)
  }, [pathname])
  return pathname
}

/** Sezioni principali: contenuto + barra in basso. Ogni cambio di sezione entra con un'animazione. */
export function AppShell() {
  const pathname = useScrollTopOnNavigate()
  return (
    <div className="shell">
      <main className="shell__main">
        <UpdatePrompt />
        <div key={pathname} className="page-enter">
          <Outlet />
        </div>
      </main>
      <TabBar />
    </div>
  )
}

/** Schermate a tutto schermo (scheda del libro, modulo, struttura). */
export function PlainShell() {
  useScrollTopOnNavigate()
  return (
    <main className="plain">
      <Outlet />
    </main>
  )
}
