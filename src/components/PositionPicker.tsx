import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Sheet } from './Sheet'
import { Stepper } from './Stepper'
import { UnitGrid } from './UnitGrid'
import { useRooms, useUnits } from '../db/hooks'
import { UNIT_KIND_LABELS } from '../db/types'
import { locationLabel } from '../db/books'
import { pluralBooks } from '../lib/text'

export type Position = { unitId?: string; cell?: string; slot?: number }

type Props = {
  open: boolean
  value: Position
  onClose: () => void
  onConfirm: (p: Position) => void
  /** Mostra il collegamento alla struttura (non dal modulo, per non perdere i dati scritti). */
  showStructureLink?: boolean
  counts?: Record<string, number>
}

/** Foglio «Dove si trova?»: stanza → mobile → vano → posto da sinistra. */
export function PositionPicker({ open, value, onClose, onConfirm, showStructureLink, counts }: Props) {
  const rooms = useRooms()
  const units = useUnits()
  const [draft, setDraft] = useState<Position>(value)
  const [roomId, setRoomId] = useState<string>()

  // All'apertura si riparte dalla posizione attuale.
  useEffect(() => {
    if (!open) return
    setDraft(value)
    const unit = units?.find((u) => u.id === value.unitId)
    setRoomId(unit?.roomId ?? rooms?.[0]?.id)
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const roomUnits = units?.filter((u) => u.roomId === roomId) ?? []
  const unit = units?.find((u) => u.id === draft.unitId)
  const hasStructure = (rooms?.length ?? 0) > 0 && (units?.length ?? 0) > 0
  const summary = locationLabel(draft, units, rooms) ?? 'Senza posizione'
  const needsCell = unit && unit.kind !== 'mensola' && !draft.cell

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Dove si trova?"
      footer={
        <>
          <p className="picker__summary">{needsCell ? 'Scegli il vano' : summary}</p>
          <button type="button" className="btn btn--primary btn--block pressable" disabled={!!needsCell} onClick={() => onConfirm(draft)}>
            Conferma posizione
          </button>
          {draft.unitId && (
            <button type="button" className="link-btn" onClick={() => setDraft({})}>
              Togli la posizione
            </button>
          )}
        </>
      }
    >
      {!hasStructure ? (
        <p className="picker__empty">
          Prima crea le stanze e i mobili della tua libreria
          {showStructureLink ? (
            <>
              {' '}
              in <Link to="/struttura">Struttura della libreria</Link>.
            </>
          ) : (
            ' da Profilo › Struttura della libreria.'
          )}
        </p>
      ) : (
        <>
          <div className="chips" role="group" aria-label="Stanza">
            {rooms!.map((r) => (
              <button key={r.id} type="button" className="chip pressable" aria-pressed={r.id === roomId} onClick={() => setRoomId(r.id)}>
                {r.name}
              </button>
            ))}
          </div>

          <div className="picker__units" role="radiogroup" aria-label="Mobile">
            {roomUnits.length === 0 && <p className="picker__empty">In questa stanza non ci sono ancora mobili.</p>}
            {roomUnits.map((u) => {
              const on = u.id === draft.unitId
              return (
                <button
                  key={u.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={`picker__unit pressable${on ? ' is-on' : ''}`}
                  onClick={() => setDraft({ unitId: u.id, cell: u.kind === 'mensola' ? undefined : u.cols * u.rows === 1 ? 'A1' : undefined, slot: draft.slot })}
                >
                  <span className="picker__unit-text">
                    <span className="picker__unit-name">{u.name}</span>
                    <span className="picker__unit-sub">
                      {UNIT_KIND_LABELS[u.kind]}
                      {u.kind !== 'mensola' && ` · ${u.cols * u.rows} vani`}
                      {counts && ` · ${pluralBooks(counts[u.id] ?? 0)}`}
                    </span>
                  </span>
                  <span className="picker__radio" aria-hidden="true" />
                </button>
              )
            })}
          </div>

          {unit && unit.kind !== 'mensola' && (
            <div className="picker__cells">
              <p className="picker__label">Tocca il vano</p>
              <UnitGrid unit={unit} selected={draft.cell} onSelect={(cell) => setDraft({ ...draft, cell })} compact />
            </div>
          )}

          {draft.unitId && (
            <Stepper
              name="posto"
              label={
                <>
                  Posto da sinistra <span className="field__hint">(facoltativo)</span>
                </>
              }
              value={draft.slot ?? 0}
              min={0}
              max={60}
              display={draft.slot ? `${draft.slot}°` : '—'}
              onChange={(v) => setDraft({ ...draft, slot: v || undefined })}
            />
          )}

          {showStructureLink && (
            <Link to="/struttura" className="link-btn picker__structure">
              Modifica la struttura della libreria
            </Link>
          )}
        </>
      )}
    </Sheet>
  )
}
