/** Una scelta tra più libri (stile in foto.css). */
export function Option({ on, onPick, title, sub }: { on: boolean; onPick: () => void; title: string; sub: string }) {
  return (
    <button type="button" role="radio" aria-checked={on} className={`fix__opt pressable${on ? ' is-on' : ''}`} onClick={onPick}>
      <span className="fix__radio" aria-hidden="true" />
      <span>
        <b>{title}</b>
        <small>{sub}</small>
      </span>
    </button>
  )
}
