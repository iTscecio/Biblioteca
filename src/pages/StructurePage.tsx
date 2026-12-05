import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { ConfirmSheet, Sheet } from '../components/Sheet'
import { Stepper } from '../components/Stepper'
import { UnitGrid } from '../components/UnitGrid'
import { useToast } from '../components/Toast'
import { EmptyState } from '../components/ui'
import { useBooks, useRooms, useUnits } from '../db/hooks'
import { addRoom, addUnit, booksOutside, deleteRoom, deleteUnit, renameRoom, updateUnit } from '../db/structure'
import { MAX_COLS, MAX_ROWS, UNIT_KIND_LABELS, type Book, type Unit, type UnitKind } from '../db/types'
import { pluralBooks } from '../lib/text'
import './structure.css'

const KIND_SHORT: Record<UnitKind, string> = { ante: 'Con ante', aperta: 'Aperta', mensola: 'Mensola' }

type Pending =
  | { type: 'resize'; unit: Unit; patch: Partial<Unit>; moved: number }
  | { type: 'delete-unit'; unit: Unit; books: number }
  | { type: 'delete-room'; roomId: string; name: string; units: number; books: number }
  | null

type NameEdit = { mode: 'new-room' } | { mode: 'room'; id: string; name: string } | { mode: 'unit'; id: string; name: string } | null

export function StructurePage() {
  const rooms = useRooms()
  const units = useUnits()
  const books = useBooks()
  const navigate = useNavigate()
  const toast = useToast()
  const [chosenRoom, setRoomId] = useState<string>()
  const [pending, setPending] = useState<Pending>(null)
  const [nameEdit, setNameEdit] = useState<NameEdit>(null)
  const [addingUnit, setAddingUnit] = useState(false)

  // Stanza scelta: la prima, finché l'utente non ne tocca un'altra (o se quella scelta non c'è più).
  const roomId = rooms?.some((r) => r.id === chosenRoom) ? chosenRoom : rooms?.[0]?.id

  const { perUnit, perCell, unplaced } = useMemo(() => countBooks(books, units), [books, units])
  const room = rooms?.find((r) => r.id === roomId)
  const roomUnits = units?.filter((u) => u.roomId === roomId) ?? []

  async function change(unit: Unit, patch: Partial<Unit>) {
    const next = { ...unit, ...patch }
    const outside = await booksOutside(unit.id, next)
    if (outside.length > 0) {
      setPending({ type: 'resize', unit, patch, moved: outside.length })
      return
    }
    await updateUnit(unit.id, patch)
  }

  if (!rooms || !units) return <div className="structure" aria-busy="true" />

  return (
    <div className="structure">
      <header className="structure__head">
        <button type="button" className="round-btn pressable" aria-label="Indietro" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/profilo'))}>
          <Icon name="back" size={20} />
        </button>
        <h1>La struttura della libreria</h1>
        <p>Ricrea i tuoi mobili: ogni vano o mensola diventa una posizione per i libri.</p>
      </header>

      <div className="structure__body page-enter">
        <div className="chips" role="group" aria-label="Stanze">
          {rooms.map((r) => (
            <button key={r.id} type="button" className="chip pressable" aria-pressed={r.id === roomId} onClick={() => setRoomId(r.id)}>
              {r.name}
            </button>
          ))}
          <button type="button" className="chip chip--dashed pressable" onClick={() => setNameEdit({ mode: 'new-room' })}>
            + Stanza
          </button>
        </div>

        {rooms.length === 0 ? (
          <EmptyState title="Nessuna stanza" text="Inizia dalla stanza dove tieni i libri, per esempio il soggiorno.">
            <button type="button" className="btn btn--primary pressable" onClick={() => setNameEdit({ mode: 'new-room' })}>
              Aggiungi una stanza
            </button>
          </EmptyState>
        ) : (
          room && (
            <>
              <div className="room-actions">
                <button type="button" className="link-btn" onClick={() => setNameEdit({ mode: 'room', id: room.id, name: room.name })}>
                  Rinomina «{room.name}»
                </button>
                <button
                  type="button"
                  className="link-btn link-btn--danger"
                  onClick={() =>
                    setPending({
                      type: 'delete-room',
                      roomId: room.id,
                      name: room.name,
                      units: roomUnits.length,
                      books: roomUnits.reduce((n, u) => n + (perUnit[u.id] ?? 0), 0),
                    })
                  }
                >
                  Elimina stanza
                </button>
              </div>

              {roomUnits.length === 0 && <p className="structure__empty">In questa stanza non ci sono ancora mobili.</p>}

              <ul className="units stagger">
                {roomUnits.map((u) => (
                  <li key={u.id} className="unit card">
                    <div className="unit__head">
                      <div>
                        <h2>{u.name}</h2>
                        <p>
                          {UNIT_KIND_LABELS[u.kind]}
                          {u.kind !== 'mensola' && ` · ${u.cols * u.rows} vani`} · {pluralBooks(perUnit[u.id] ?? 0)}
                        </p>
                      </div>
                      <div className="unit__tools">
                        <button type="button" className="btn btn--soft btn--small pressable" onClick={() => setNameEdit({ mode: 'unit', id: u.id, name: u.name })}>
                          Rinomina
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn--danger pressable"
                          aria-label={`Elimina ${u.name}`}
                          onClick={() => setPending({ type: 'delete-unit', unit: u, books: perUnit[u.id] ?? 0 })}
                        >
                          <Icon name="trash" size={18} />
                        </button>
                      </div>
                    </div>

                    <UnitGrid unit={u} cellCounts={perCell[u.id] ?? {}} />

                    <div className="segmented" role="group" aria-label="Tipo di mobile">
                      {(Object.keys(KIND_SHORT) as UnitKind[]).map((k) => (
                        <button key={k} type="button" aria-pressed={u.kind === k} onClick={() => change(u, { kind: k, ...(u.kind === 'mensola' && k !== 'mensola' ? { cols: 2, rows: 3 } : {}) })}>
                          {KIND_SHORT[k]}
                        </button>
                      ))}
                    </div>

                    {u.kind !== 'mensola' && (
                      <div className="stepper-pair">
                        <Stepper name="colonne" label="Colonne" value={u.cols} min={1} max={MAX_COLS} onChange={(v) => change(u, { cols: v })} />
                        <Stepper name="ripiani" label="Ripiani" value={u.rows} min={1} max={MAX_ROWS} onChange={(v) => change(u, { rows: v })} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>

              <button type="button" className="btn btn--primary btn--block pressable" onClick={() => setAddingUnit(true)}>
                <Icon name="plus" size={20} /> Aggiungi un mobile o una mensola
              </button>
            </>
          )
        )}

        <p className="structure__note">
          {unplaced > 0 ? `${pluralBooks(unplaced)} senza posizione. ` : ''}
          Se togli un vano, un mobile o una stanza, i libri non vengono cancellati: passano in «Senza posizione».
        </p>
      </div>

      <NameSheet
        edit={nameEdit}
        onClose={() => setNameEdit(null)}
        onSave={async (name) => {
          if (!nameEdit) return
          if (nameEdit.mode === 'new-room') {
            const id = await addRoom(name)
            setRoomId(id)
            toast(`Stanza «${name}» aggiunta`)
          } else if (nameEdit.mode === 'room') {
            await renameRoom(nameEdit.id, name)
          } else {
            await updateUnit(nameEdit.id, { name })
          }
          setNameEdit(null)
        }}
      />

      {roomId && (
        <AddUnitSheet
          open={addingUnit}
          onClose={() => setAddingUnit(false)}
          onAdd={async (input) => {
            await addUnit({ roomId, ...input })
            setAddingUnit(false)
            toast(`${input.kind === 'mensola' ? 'Mensola' : 'Mobile'} aggiunto`)
          }}
        />
      )}

      <ConfirmSheet
        open={pending !== null}
        destructive={pending?.type !== 'resize'}
        title={
          pending?.type === 'resize'
            ? 'Alcuni vani spariscono'
            : pending?.type === 'delete-unit'
              ? `Eliminare «${pending.unit.name}»?`
              : pending?.type === 'delete-room'
                ? `Eliminare «${pending.name}»?`
                : ''
        }
        confirmLabel={pending?.type === 'resize' ? 'Cambia comunque' : 'Sì, elimina'}
        message={pendingMessage(pending)}
        onCancel={() => setPending(null)}
        onConfirm={async () => {
          if (!pending) return
          let moved = 0
          if (pending.type === 'resize') moved = await updateUnit(pending.unit.id, pending.patch)
          if (pending.type === 'delete-unit') moved = await deleteUnit(pending.unit.id)
          if (pending.type === 'delete-room') moved = await deleteRoom(pending.roomId)
          setPending(null)
          toast(moved > 0 ? `${pluralBooks(moved)} in «Senza posizione»` : 'Fatto')
        }}
      />
    </div>
  )
}

function pendingMessage(p: Pending): string {
  if (!p) return ''
  if (p.type === 'resize') return `${pluralBooks(p.moved)} si trovano in vani che spariscono: non verranno cancellati, passeranno in «Senza posizione».`
  if (p.type === 'delete-unit') return p.books > 0 ? `I suoi ${pluralBooks(p.books)} non verranno cancellati: passeranno in «Senza posizione».` : 'Il mobile è vuoto.'
  const parts = [`Verranno eliminati anche ${p.units === 1 ? 'il suo mobile' : `i suoi ${p.units} mobili`}.`]
  if (p.units === 0) parts[0] = 'La stanza è vuota.'
  if (p.books > 0) parts.push(`I ${pluralBooks(p.books)} che contiene passeranno in «Senza posizione».`)
  return parts.join(' ')
}

function countBooks(books: Book[] | undefined, units: Unit[] | undefined) {
  const perUnit: Record<string, number> = {}
  const perCell: Record<string, Record<string, number>> = {}
  let unplaced = 0
  const unitIds = new Set(units?.map((u) => u.id))
  for (const b of books ?? []) {
    if (!b.unitId || !unitIds.has(b.unitId)) {
      unplaced++
      continue
    }
    perUnit[b.unitId] = (perUnit[b.unitId] ?? 0) + 1
    if (b.cell) {
      perCell[b.unitId] ??= {}
      perCell[b.unitId][b.cell] = (perCell[b.unitId][b.cell] ?? 0) + 1
    }
  }
  return { perUnit, perCell, unplaced }
}

function NameSheet({ edit, onClose, onSave }: { edit: NameEdit; onClose: () => void; onSave: (name: string) => Promise<void> }) {
  const [name, setName] = useState('')
  useEffect(() => {
    if (edit) setName(edit.mode === 'new-room' ? '' : edit.name)
  }, [edit])
  const title = edit?.mode === 'new-room' ? 'Nuova stanza' : edit?.mode === 'room' ? 'Rinomina la stanza' : 'Rinomina il mobile'
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (name.trim()) await onSave(name.trim())
  }
  return (
    <Sheet open={edit !== null} onClose={onClose} title={title}>
      <form className="sheet-form" onSubmit={submit}>
        <label className="field">
          Nome
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={edit?.mode === 'unit' ? 'Es. Libreria a due ante' : 'Es. Soggiorno'} autoFocus enterKeyHint="done" />
        </label>
        <button type="submit" className="btn btn--primary btn--block pressable" disabled={!name.trim()}>
          Salva
        </button>
      </form>
    </Sheet>
  )
}

function AddUnitSheet({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (u: { name: string; kind: UnitKind; cols: number; rows: number }) => Promise<void> }) {
  const [kind, setKind] = useState<UnitKind>('ante')
  const [name, setName] = useState('')
  const [cols, setCols] = useState(2)
  const [rows, setRows] = useState(3)
  useEffect(() => {
    if (open) {
      setKind('ante')
      setName('')
      setCols(2)
      setRows(3)
    }
  }, [open])
  const placeholder = kind === 'mensola' ? 'Es. Mensola del corridoio' : kind === 'ante' ? 'Es. Libreria a due ante' : 'Es. Scaffale dello studio'
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const fallback = kind === 'mensola' ? 'Mensola' : kind === 'ante' ? 'Libreria con ante' : 'Libreria'
    await onAdd({ name: name.trim() || fallback, kind, cols, rows })
  }
  return (
    <Sheet open={open} onClose={onClose} title="Nuovo mobile">
      <form className="sheet-form" onSubmit={submit}>
        <div className="segmented" role="group" aria-label="Tipo">
          {(Object.keys(KIND_SHORT) as UnitKind[]).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
              {KIND_SHORT[k]}
            </button>
          ))}
        </div>
        <label className="field">
          Nome
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={placeholder} />
        </label>
        {kind !== 'mensola' && (
          <>
            <div className="stepper-pair">
              <Stepper name="colonne" label="Colonne" value={cols} min={1} max={MAX_COLS} onChange={setCols} />
              <Stepper name="ripiani" label="Ripiani" value={rows} min={1} max={MAX_ROWS} onChange={setRows} />
            </div>
            <UnitGrid unit={{ kind, cols, rows }} compact />
          </>
        )}
        {kind === 'mensola' && <UnitGrid unit={{ kind, cols: 1, rows: 1 }} />}
        <button type="submit" className="btn btn--primary btn--block pressable">
          Aggiungi
        </button>
      </form>
    </Sheet>
  )
}
