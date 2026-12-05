import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { TabBar } from './TabBar'

export function AppShell() {
  const { pathname } = useLocation()

  // Ogni sezione si apre dall'inizio, come nelle app native.
  useEffect(() => {
    window.scrollTo?.(0, 0)
  }, [pathname])

  return (
    <div className="shell">
      <main className="shell__main">
        <Outlet />
      </main>
      <TabBar />
    </div>
  )
}
