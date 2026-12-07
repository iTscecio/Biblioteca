/* eslint-disable react-refresh/only-export-components */
import { useEffect, useState } from 'react'
import { unitCells } from '../db/books'
import type { Room, Unit } from '../db/types'
import { pluralBooks } from '../lib/text'
import type { Position } from './PositionPicker'
import { Sheet } from './Sheet'

/** Nome breve di un ripiano («Vano A2») e il mobile a cui appartiene. */
export function placeName(p: Position, units?: Unit[], rooms?: Room[]): { title: string; sub?: string } {
  const unit = units?.find((u) => u.id === p.unitId)
  if (!unit) return { title: 'Senza posizione' }
  const room = rooms && rooms.length > 1 ? rooms.find((r) => r.id === unit.roomId)?.name : undefined
  const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(', ') || undefined
  return p.cell && unit.kind !== 'mensola' ? { title: `Vano ${p.cell}`, sub: join(unit.name, room) } : { title: unit.name, sub: join(room) }
}

/** Se il mobile o il vano non esistono più, il libro resta senza posizione. */
export function validPos(p: Position | undefined, units?: Unit[]): Position {
  if (!p?.unitId || !units) return p ?? {}
  const unit = units.find((u) => u.id === p.unitId)
  if (!unit) return {}
  if (unit.kind === 'mensola') return { unitId: unit.id }
  return p.cell && unitCells(unit).includes(p.cell) ? { unitId: unit.id, cell: p.cell } : {}
}

/** Libri per ripiano. */
export function countBooks(list: Position[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const p of list) if (p.unitId) m.set(`${p.unitId}|${p.cell ?? ''}`, (m.get(`${p.unitId}|${p.cell ?? ''}`) ?? 0) + 1)
  return m
}

/** Un mobile con un vano solo non fa scegliere niente. */
const pick = (u: Unit): Position => ({ unitId: u.id, cell: unitCells(u).length === 1 ? 'A1' : undefined })

type Props = { open: boolean; units?: Unit[]; rooms?: Room[]; title: string; verb: string; hint?: string; value: Position; counts: Map<string, number>; onClose: () => void; onConfirm: (p: Position) => void }

/** Foglio per scegliere il ripiano: prima il mobile, poi il vano sul disegno (IMPR-029). */
export function ShelfSheet({ open, units, rooms, title, verb, hint, value, counts, onClose, onConfirm }: Props) {
  const [draft, setDraft] = useState<Position>(value)
  useEffect(() => {
    if (open) setDraft(value.unitId || !units?.[0] ? value : pick(units[0]))
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const unit = units?.find((u) => u.id === draft.unitId)
  const cells = unit ? unitCells(unit) : []
  const missing = !unit || (cells.length > 0 && !draft.cell)
  const manyRooms = (rooms?.length ?? 0) > 1
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <button type="button" className="btn btn--primary btn--block pressable" disabled={missing} onClick={() => onConfirm(draft)}>
            {missing ? 'Tocca un vano' : draft.cell ? `${verb} ${verb === 'Metti' ? 'nel' : 'il'} vano ${draft.cell}` : `${verb} ${verb === 'Metti' ? 'in ' : ''}«${unit.name}»`}
          </button>
          <button type="button" className="link-btn codici__type" onClick={() => onConfirm({})}>
            Senza posizione
          </button>
        </>
      }
    >
      {hint && <p className="codici__help">{hint}</p>}
      <div className="chips shelf-sheet__units" role="group" aria-label="Mobile">
        {units?.map((u) => (
          <button key={u.id} type="button" className="chip pressable" aria-pressed={u.id === draft.unitId} onClick={() => u.id !== draft.unitId && setDraft(pick(u))}>
            {u.name}
            {manyRooms && `, ${rooms?.find((r) => r.id === u.roomId)?.name ?? ''}`}
          </button>
        ))}
      </div>
      {unit && cells.length > 0 && (
        <div className="shelf-sheet__case" role="radiogroup" aria-label="Vano" style={{ gridTemplateColumns: `repeat(${unit.cols}, minmax(0, 1fr))` }}>
          {cells.map((c) => {
            const n = counts.get(`${unit.id}|${c}`) ?? 0
            return (
              <button key={c} type="button" role="radio" aria-checked={c === draft.cell} aria-label={`Vano ${c}, ${n ? pluralBooks(n) : 'vuoto'}`} className="shelf-cell" onClick={() => setDraft({ unitId: unit.id, cell: c })}>
                {c}
                <small>{n || 'vuoto'}</small>
              </button>
            )
          })}
        </div>
      )}
    </Sheet>
  )
}
