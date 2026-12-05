import { useEffect, useState } from 'react'
import { registerSW } from 'virtual:pwa-register'

type Updater = (reload?: boolean) => Promise<void>

let updater: Updater | null = null
let needRefresh = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

/** Registra il service worker una sola volta; quando c'è una nuova versione, avvisa l'interfaccia. */
export function setupUpdates() {
  if (updater || typeof window === 'undefined' || !('serviceWorker' in navigator)) return
  updater = registerSW({
    immediate: true,
    onNeedRefresh() {
      needRefresh = true
      notify()
    },
    onRegisteredSW(_url, registration) {
      // Controlla gli aggiornamenti quando l'app torna in primo piano e ogni ora.
      if (!registration) return
      const check = () => void registration.update().catch(() => {})
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
      setInterval(check, 60 * 60 * 1000)
    },
  })
}

/**
 * Avviso «È pronta una nuova versione · Aggiorna» (IMPR-004).
 * Compare solo nelle sezioni principali, mai sopra un modulo a metà.
 */
export function UpdatePrompt() {
  const [visible, setVisible] = useState(needRefresh)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const l = () => setVisible(needRefresh)
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  }, [])

  if (!visible) return null
  return (
    <div className="update-banner" role="status">
      <span>È pronta una nuova versione</span>
      <button
        type="button"
        className="update-banner__btn pressable"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          await updater?.(true)
        }}
      >
        {busy ? 'Un attimo…' : 'Aggiorna'}
      </button>
      <button
        type="button"
        className="update-banner__later"
        aria-label="Più tardi"
        onClick={() => {
          needRefresh = false
          notify()
        }}
      >
        ×
      </button>
    </div>
  )
}
