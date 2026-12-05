import { flushSync } from 'react-dom'
import { prefersReducedMotion } from './motion'

type VT = { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> }
type DocWithVT = Document & { startViewTransition?: (cb: () => void) => VT }

/**
 * Applica un cambiamento con una transizione animata quando il browser la supporta
 * (Safari 18+): gli elementi con lo stesso viewTransitionName scivolano al nuovo posto.
 */
export function withViewTransition(update: () => void): void {
  const doc = document as DocWithVT
  if (!doc.startViewTransition || prefersReducedMotion()) {
    update()
    return
  }
  const t = doc.startViewTransition(() => flushSync(update))
  // Una transizione interrotta (per esempio ruotando il telefono) non è un errore.
  t.ready.catch(() => {})
  t.finished.catch(() => {})
}
