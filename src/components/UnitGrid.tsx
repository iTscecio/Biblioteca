import type { Unit } from '../db/types'
import { unitCells } from '../db/books'
import './UnitGrid.css'

const SPINES = ['#2F5D46', '#B5573A', '#C9B48F', '#3E4A5C', '#8C3B2E', '#5E7A5A', '#D8C7A6']

type Props = {
  unit: Pick<Unit, 'cols' | 'rows' | 'kind'>
  selected?: string
  onSelect?: (cell: string) => void
  /** Libri per vano, per mostrare i dorsi. */
  cellCounts?: Record<string, number>
  compact?: boolean
}

function doorLabels(cols: number): string[] {
  if (cols === 1) return ['Anta']
  if (cols === 2) return ['Anta sinistra', 'Anta destra']
  return Array.from({ length: cols }, (_, i) => `Anta ${i + 1}`)
}

/** Disegno del mobile: una griglia di vani in una cornice di legno. */
export function UnitGrid({ unit, selected, onSelect, cellCounts, compact }: Props) {
  if (unit.kind === 'mensola') {
    return (
      <div className="ugrid ugrid--shelf" aria-hidden="true">
        <div className="ugrid__shelf-books">
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} style={{ height: 22 + ((i * 7) % 14), background: SPINES[i % SPINES.length] }} />
          ))}
        </div>
        <div className="ugrid__plank" />
      </div>
    )
  }
  const cells = unitCells(unit)
  const columns = { gridTemplateColumns: `repeat(${unit.cols}, minmax(0, 1fr))` }
  return (
    <div className={`ugrid${compact ? ' ugrid--compact' : ''}`}>
      {unit.kind === 'ante' && (
        <div className="ugrid__doors" style={columns} aria-hidden="true">
          {doorLabels(unit.cols).map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
      )}
      <div className="ugrid__cells" style={columns} role={onSelect ? 'radiogroup' : undefined} aria-label={onSelect ? 'Vano' : undefined}>
        {cells.map((cell, i) => {
          const n = cellCounts?.[cell] ?? 0
          const on = cell === selected
          const content = (
            <>
              <span className="ugrid__cell-top">
                <b>{cell}</b>
                {cellCounts && <span>{n}</span>}
              </span>
              {!compact && (
                <span className="ugrid__spines" aria-hidden="true">
                  {Array.from({ length: Math.min(n, 9) }, (_, k) => (
                    <span key={k} style={{ height: 22 + ((k * 11 + i * 3) % 16), background: SPINES[(k + i) % SPINES.length] }} />
                  ))}
                </span>
              )}
            </>
          )
          return onSelect ? (
            <button
              key={cell}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={`Vano ${cell}${cellCounts ? `, ${n} libri` : ''}`}
              className={`ugrid__cell pressable${on ? ' is-on' : ''}`}
              onClick={() => onSelect(cell)}
            >
              {content}
            </button>
          ) : (
            <div key={cell} className="ugrid__cell">
              {content}
            </div>
          )
        })}
      </div>
    </div>
  )
}
