export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
}

/** Durata reale di un'animazione: zero se l'utente ha chiesto di ridurre il movimento. */
export function motionMs(ms: number): number {
  return prefersReducedMotion() ? 0 : ms
}
