import { useEffect, useLayoutEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'

function useScrollTopOnNavigate() {
  const { pathname } = useLocation()
  // Ogni schermata si apre dall'inizio, come nelle app native.
  useEffect(() => {
    window.scrollTo?.(0, 0)
  }, [pathname])
  return pathname
}

/** Colora tutta la pagina, barra dell'ora compresa, con il colore della sezione aperta. */
function useSectionColor(section: string) {
  useLayoutEffect(() => {
    const root = document.documentElement
    if (section) root.dataset.section = section
    else delete root.dataset.section
    const paint = () => {
      const color = getComputedStyle(root).getPropertyValue('--c-page').trim()
      if (color) document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', color))
    }
    paint()
    const dark = window.matchMedia?.('(prefers-color-scheme: dark)')
    dark?.addEventListener?.('change', paint)
    return () => dark?.removeEventListener?.('change', paint)
  }, [section])
}

/** Schermata principale e le quattro sezioni (IMPR-026): niente barra in basso. */
export function AppShell() {
  const pathname = useScrollTopOnNavigate()
  useSectionColor(pathname.split('/')[1] ?? '')
  return (
    <main key={pathname} className="shell">
      <Outlet />
    </main>
  )
}

/** Schermate a tutto schermo (scheda del libro, modulo, struttura). */
export function PlainShell() {
  useScrollTopOnNavigate()
  useSectionColor('')
  return (
    <main className="plain">
      <Outlet />
    </main>
  )
}
