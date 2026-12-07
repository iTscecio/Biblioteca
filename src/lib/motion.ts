export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
}

/** Durata reale di un'animazione: zero se l'utente ha chiesto di ridurre il movimento. */
export function motionMs(ms: number): number {
  return prefersReducedMotion() ? 0 : ms
}

/** Le animazioni grandi si fanno solo se il telefono le regge e l'utente le vuole. */
export function canAnimate(): boolean {
  return typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function' && !prefersReducedMotion()
}
