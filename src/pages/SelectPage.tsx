import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookCover } from '../components/BookCover'
import { Chips } from '../components/Chips'
import { Icon } from '../components/Icon'
import { PositionPicker } from '../components/PositionPicker'
import { ConfirmSheet, Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { deleteBooks, locationLabel, updateBooks } from '../db/books'
import { useBooks, useRooms, useUnits } from '../db/hooks'
import { READING_LABELS, type ReadingStatus } from '../db/types'
import { AGE_PRESETS, BASE_GENRES } from '../lib/presets'
import { getPref } from '../lib/prefs'
import { SORTS, sortBooks } from '../lib/sort'
import { ageLabel, pluralBooks } from '../lib/text'
import './foto.css'
import './codici.css'

type Kind = 'genre' | 'age' | 'read'
const NONE = 'Nessuno'
const READ = Object.entries(READING_LABELS) as [ReadingStatus, string][]
const TITLES: Record<Kind, string> = { genre: 'Genere', age: 'Età', read: 'Lettura' }

/** Scegli più libri e cambia a tutti posizione, genere, età o lettura, oppure eliminali (IMPR-027). */
export function SelectPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const books = useBooks()
  const units = useUnits()
  const rooms = useRooms()
  const [chosen, setChosen] = useState<Set<string>>(new Set())
  const [kind, setKind] = useState<Kind>()
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [picker, setPicker] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const sorted = useMemo(() => sortBooks(books ?? [], getPref('lib.sort', SORTS, 'recenti'), units, rooms), [books, units, rooms])
  const genres = useMemo(() => [...new Set([...BASE_GENRES, ...(books ?? []).map((b) => b.genre ?? '').filter(Boolean)])], [books])
  const ids = sorted.filter((b) => chosen.has(b.id)).map((b) => b.id)
  const n = ids.length
  const options: Record<Kind, string[]> = { genre: [...genres, NONE], age: [...AGE_PRESETS.map((a) => a.label), NONE], read: [...READ.map(([, l]) => l), NONE] }

  const toggle = (id: string) =>
    setChosen((s) => {
      const next = new Set(s)
      if (!next.delete(id)) next.add(id)
      return next
    })
  const open = (k: Kind) => {
    setValue('')
    setKind(k)
  }

  async function change(patch: Parameters<typeof updateBooks>[1]) {
    setBusy(true)
    try {
      await updateBooks(ids, patch)
      setKind(undefined)
      setPicker(false)
      toast(n === 1 ? 'Cambiato 1 libro' : `Cambiati ${n} libri`)
    } catch (e) {
      console.error(e)
      toast('Non sono riuscito a cambiarli. Riprova.')
    } finally {
      setBusy(false)
    }
  }
  const apply = () => {
    if (kind === 'genre') return change({ genre: value === NONE ? undefined : value })
    if (kind === 'read') return change({ readingStatus: READ.find(([, l]) => l === value)?.[0] })
    const age = AGE_PRESETS.find((a) => a.label === value)
    return change({ ageMin: age?.min, ageMax: age?.max })
  }

  return (
    <div className="foto page-enter">
      <header className="select__head">
        <div>
          <button type="button" className="link-btn" onClick={() => navigate('/libreria')}>
            Fine
          </button>
          <button type="button" className="link-btn" onClick={() => setChosen(n === sorted.length ? new Set() : new Set(sorted.map((b) => b.id)))}>
            {n && n === sorted.length ? 'Deseleziona tutti' : 'Seleziona tutti'}
          </button>
        </div>
        <h1 aria-live="polite">{n ? `${pluralBooks(n)} ${n === 1 ? 'scelto' : 'scelti'}` : 'Scegli i libri'}</h1>
      </header>
      <ul className="select__list">
        {sorted.map((b) => (
          <li key={b.id}>
            <button type="button" className="select__row" aria-pressed={chosen.has(b.id)} onClick={() => toggle(b.id)}>
              <span className="select__box" aria-hidden="true">
                <Icon name="check" size={16} />
              </span>
              <BookCover book={b} size="s" />
              <span className="select__text">
                <b>{b.title}</b>
                <span>{b.author}</span>
                <small>
                  {[b.genre, ageLabel(b.ageMin, b.ageMax), b.readingStatus && READING_LABELS[b.readingStatus], locationLabel(b, units, rooms, { withRoom: false, withSlot: false }) ?? 'Senza posizione'].filter(Boolean).join(' · ')}
                </small>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <footer className="foto__bar select__bar">
        <p>Cambia a tutti quelli scelti</p>
        <div>
          <button type="button" className="btn btn--soft pressable" disabled={!n} onClick={() => setPicker(true)}>
            Posizione
          </button>
          {(['genre', 'age', 'read'] as const).map((k) => (
            <button key={k} type="button" className="btn btn--soft pressable" disabled={!n} onClick={() => open(k)}>
              {TITLES[k]}
            </button>
          ))}
        </div>
        <button type="button" className="link-btn link-btn--danger" disabled={!n} onClick={() => setConfirm(true)}>
          Elimina
        </button>
      </footer>

      <Sheet
        open={!!kind}
        onClose={() => setKind(undefined)}
        title={kind ? TITLES[kind] : ''}
        footer={
          <button type="button" className="btn btn--primary btn--block pressable" disabled={!value || busy} onClick={apply}>
            Cambia a {pluralBooks(n)}
          </button>
        }
      >
        <div className="fix__manual">
          <p className="codici__help">Cambia solo questo. «Nessuno» lo toglie.</p>
          {kind && <Chips label={TITLES[kind]} options={options[kind]} value={value} onPick={setValue} />}
        </div>
      </Sheet>
      <PositionPicker open={picker} value={{}} onClose={() => setPicker(false)} onConfirm={(p) => change({ unitId: p.unitId, cell: p.unitId ? p.cell : undefined, slot: undefined })} />
      <ConfirmSheet
        open={confirm}
        title={`Eliminare ${pluralBooks(n)}?`}
        destructive
        confirmLabel={`Elimina ${pluralBooks(n)}`}
        message={n === 1 ? 'Sparisce dalla libreria con le sue note e la copertina. Non si può annullare.' : 'Spariscono dalla libreria con le loro note e copertine. Non si può annullare.'}
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          await deleteBooks(ids)
          setChosen(new Set())
          setConfirm(false)
          toast(n === 1 ? 'Eliminato 1 libro' : `Eliminati ${n} libri`)
        }}
      />
    </div>
  )
}
