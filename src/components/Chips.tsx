/** Gruppo di gettoni: se ne sceglie uno; toccandolo di nuovo si torna a vuoto. */
export function Chips({ label, options, value, empty, onPick }: { label: string; options: string[]; value: string; empty?: string; onPick: (v: string) => void }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o} type="button" className="chip pressable" aria-pressed={value === o} onClick={() => onPick(value === o ? '' : o)}>
          {o || empty}
        </button>
      ))}
    </div>
  )
}
