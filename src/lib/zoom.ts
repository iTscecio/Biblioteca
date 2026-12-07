import { canAnimate } from './motion'

/** Le quattro sezioni della schermata principale, con il colore del loro rettangolo. */
export type SectionId = 'libreria' | 'aggiungi' | 'cerca' | 'profilo'
/** Le due schede di «Aggiungi»: allargandosi prendono il colore della pagina che aprono (IMPR-030). */
export type CardId = 'codici' | 'mano'
type ZoomId = SectionId | CardId
const isCard = (id: ZoomId): id is CardId => id === 'codici' || id === 'mano'

/** Sfuma tra il colore della scheda e quello della pagina. */
function tint(el: HTMLElement, opening: boolean) {
  const card = getComputedStyle(el).backgroundColor
  const page = getComputedStyle(document.documentElement).getPropertyValue('--c-bg').trim()
  el.animate([{ backgroundColor: opening ? card : page }, { backgroundColor: opening ? page : card }], { duration: GROW, fill: 'both' })
}

const GROW = 340
const FADE = 200
const EASE = 'cubic-bezier(0.3, 0.9, 0.3, 1)'
const tile = (id: ZoomId) => document.querySelector<HTMLElement>(`[data-tile="${id}"]`)

const clip = (r: DOMRect) =>
  `inset(${Math.max(0, r.top)}px ${Math.max(0, innerWidth - r.right)}px ${Math.max(0, innerHeight - r.bottom)}px ${Math.max(0, r.left)}px round 24px)`
const FULL = 'inset(0px 0px 0px 0px round 0px)'

function panel(id: ZoomId): HTMLElement | null {
  if (!canAnimate()) return null
  document.querySelectorAll('.zoom-panel').forEach((n) => n.remove())
  const el = document.createElement('div')
  el.className = `zoom-panel zoom-panel--${id}`
  document.body.append(el)
  return el
}

/** Il rettangolo si allarga a tutto schermo, poi lascia vedere la sezione. */
export function zoomIn(id: ZoomId, go: () => void): void {
  const from = tile(id)?.getBoundingClientRect()
  const el = from && panel(id)
  if (!el) return go()
  el.animate([{ clipPath: clip(from) }, { clipPath: FULL }], { duration: GROW, easing: EASE, fill: 'both' })
  if (isCard(id)) tint(el, true)
  // Timer e non «finished»: la sezione si apre comunque, anche se l'animazione si interrompe.
  setTimeout(() => {
    go()
    el.style.pointerEvents = 'none'
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE, delay: 40, fill: 'both' })
    setTimeout(() => el.remove(), FADE + 60)
  }, GROW - 20)
}

/** Tornando indietro la sezione si richiude nel suo rettangolo. */
export function zoomOut(id: ZoomId, go: () => void): void {
  const el = panel(id)
  if (!el) return go()
  if (isCard(id)) el.style.backgroundColor = 'var(--c-bg)'
  el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 110, fill: 'both' })
  setTimeout(() => {
    go()
    el.style.pointerEvents = 'none'
    let tries = 0
    const shrink = () => {
      const to = tile(id)
      if (!to && tries++ < 30) return void requestAnimationFrame(shrink)
      if (isCard(id)) {
        el.style.backgroundColor = ''
        tint(el, false)
      }
      if (to) el.animate([{ clipPath: FULL }, { clipPath: clip(to.getBoundingClientRect()) }], { duration: GROW, easing: EASE, fill: 'both' })
      el.animate([{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: GROW + 120, fill: 'both' })
    }
    requestAnimationFrame(shrink)
    setTimeout(() => el.remove(), GROW + 700)
  }, 110)
}
