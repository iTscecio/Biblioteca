import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/Sheet'
import { PositionPicker, type Position } from '../components/PositionPicker'
import { useToast } from '../components/Toast'
import { useBooks, useRooms, useUnits } from '../db/hooks'
import { locationLabel } from '../db/books'
import { newScan, resolveScan, saveScans, scanReady, withDuplicate, type ScanItem } from '../db/codici'
import { normalizeIsbn } from '../lib/isbn'
import { getJsonPref, setJsonPref } from '../lib/prefs'
import { startScanner } from '../lib/scanner'
import { pluralBooks } from '../lib/text'
import './foto.css'
import './codici.css'

const LABEL: Record<ScanItem['status'], string> = { wait: 'Lo cerco…', ok: 'Trovato', dup: 'Già in libreria', none: 'Non è nei cataloghi', offline: 'Cataloghi non raggiungibili' }
const TONE: Record<ScanItem['status'], string> = { wait: 'non', ok: 'ok', dup: 'dup', none: 'chk', offline: 'chk' }
const SAVED = 'codici.lista'

export function CodiciPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const rooms = useRooms()
  const units = useUnits()
  const books = useBooks()
  const [view, setView] = useState<'scan' | 'list'>('scan')
  const [pos, setPos] = useState<Position>(() => getJsonPref<Position>('foto.pos', {}))
  // La lista resta salvata: se l'iPhone chiude l'app a metà, si riprende da qui.
  const [items, setItems] = useState<ScanItem[]>(() => getJsonPref<ScanItem[]>(SAVED, []))
  const [lastIsbn, setLastIsbn] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const [camera, setCamera] = useState<'starting' | 'on' | 'denied' | 'error'>('starting')
  const [attempt, setAttempt] = useState(0)
  const [picker, setPicker] = useState(false)
  const [typing, setTyping] = useState(false)
  const [editIsbn, setEditIsbn] = useState<string>()
  const [saving, setSaving] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  /** Ultimo codice visto dalla fotocamera: finché resta inquadrato non si ripete. */
  const inView = useRef<string>(undefined)
  const seen = useRef(new Set(items.map((i) => i.isbn)))

  useEffect(() => setJsonPref(SAVED, items), [items])
  useEffect(() => {
    if (units && pos.unitId && !units.some((u) => u.id === pos.unitId)) setPos({})
  }, [units, pos.unitId])

  const resolve = useCallback(async (item: ScanItem) => {
    const done = await resolveScan(item).catch((): ScanItem => ({ ...item, status: 'offline' }))
    // Se nel frattempo è stato tolto o scritto a mano, non si tocca.
    setItems((l) => l.map((i) => (i.isbn === item.isbn && i.status === 'wait' ? done : i)))
  }, [])

  // Libri rimasti a metà dall'ultima volta.
  useEffect(() => {
    items.filter((i) => i.status === 'wait').forEach((i) => void resolve(i))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const add = useCallback(
    (raw: string) => {
      const { value, valid } = normalizeIsbn(raw)
      if (!valid || !/^97[89]/.test(value)) {
        setNotice('Questo non è il codice di un libro: cerca quello che comincia con 978 o 979.')
        return
      }
      setNotice(undefined)
      setLastIsbn(value)
      if (seen.current.has(value)) return
      seen.current.add(value)
      const item = newScan(value)
      setItems((l) => [item, ...l])
      void resolve(item)
    },
    [resolve],
  )

  useEffect(() => {
    if (view !== 'scan' || !video.current) return
    const ctrl = new AbortController()
    inView.current = undefined
    setCamera('starting')
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamera('error')
      return
    }
    const el = video.current
    const onPlay = () => setCamera('on')
    el.addEventListener('playing', onPlay)
    const onCode = (code: string) => {
      if (code === inView.current) return
      inView.current = code
      add(code)
    }
    startScanner(el, onCode, ctrl.signal).catch((e: Error) => {
      if (ctrl.signal.aborted) return
      ctrl.abort()
      console.error(e)
      setCamera(e.name === 'NotAllowedError' ? 'denied' : 'error')
    })
    // Tornando nell'app dopo una telefonata il video può essere fermo: si riaccende.
    const onVisible = () => document.visibilityState === 'visible' && setAttempt((n) => n + 1)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      ctrl.abort()
      el.removeEventListener('playing', onPlay)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [view, attempt, add])

  const where = (id?: string) => {
    const b = books?.find((x) => x.id === id)
    return b ? (locationLabel(b, units, rooms, { withSlot: false }) ?? 'senza posizione') : undefined
  }
  const sub = (i: ScanItem) => {
    if (i.status === 'wait') return `Codice ${i.isbn}`
    if (i.status === 'dup') return `Ce l’hai: ${where(i.dupOfId) ?? 'in libreria'}`
    if (scanReady(i)) return [i.author, i.publisher, i.year].filter(Boolean).join(' · ')
    return i.status === 'offline' ? 'Riprova più tardi oppure scrivi titolo e autore' : 'Scrivi titolo e autore: il codice è già salvato'
  }
  const titleOf = (i: ScanItem) => i.title || (i.status === 'wait' ? 'Un attimo…' : 'Libro da completare')
  const remove = (isbn: string) => {
    seen.current.delete(isbn)
    setItems((l) => l.filter((i) => i.isbn !== isbn))
    setEditIsbn(undefined)
  }
  const last = items.find((i) => i.isbn === lastIsbn) ?? items[0]
  const ready = items.filter((i) => i.selected && scanReady(i))
  const editing = items.find((i) => i.isbn === editIsbn)

  async function save() {
    setSaving(true)
    try {
      const { added, copies } = await saveScans(items, pos)
      // Restano solo i libri ancora da completare; gli altri sono salvati o lasciati fuori apposta.
      const left = items.filter((i) => !scanReady(i))
      seen.current = new Set(left.map((i) => i.isbn))
      setItems(left)
      setJsonPref(SAVED, left)
      toast([added.length && `${added.length === 1 ? 'Aggiunto' : 'Aggiunti'} ${pluralBooks(added.length)}`, copies && (copies === 1 ? '1 copia in più' : `${copies} copie in più`)].filter(Boolean).join(' e '))
      if (!left.length) navigate(added[0] ? `/libreria?trova=${added[0]}` : '/libreria')
    } catch (e) {
      console.error(e)
      toast('Non sono riuscito a salvare. Riprova.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="foto codici page-enter">
      {view === 'scan' ? (
        <>
          <header className="codici__top">
            <button type="button" className="foto__back" aria-label="Indietro" onClick={() => navigate('/aggiungi')}>
              <Icon name="back" size={22} />
            </button>
            <button type="button" className="codici__where" onClick={() => setPicker(true)}>
              <span>{locationLabel(pos, units, rooms, { withRoom: false, withSlot: false }) ?? 'Senza posizione'}</span>
              <b>Cambia</b>
            </button>
          </header>
          <div className="foto__intro">
            <h1>Inquadra i codici</h1>
            <p>Il codice a barre è sul retro. Un libro dopo l’altro, senza toccare niente.</p>
          </div>
          <div className={`codici__camera codici__camera--${last && lastIsbn ? TONE[last.status] : 'idle'}`}>
            <video ref={video} playsInline muted aria-label="Fotocamera" />
            {camera === 'on' && <span key={lastIsbn} className="codici__frame" aria-hidden="true" />}
            {camera === 'starting' && <p>Accendo la fotocamera…</p>}
            {(camera === 'denied' || camera === 'error') && (
              <div className="codici__off" role="alert">
                <p>{camera === 'denied' ? 'Serve il permesso di usare la fotocamera. Tocca «Riprova» e scegli Consenti.' : 'La fotocamera non si accende. Riprova, oppure scrivi il codice.'}</p>
                <button type="button" className="btn btn--soft pressable" onClick={() => setAttempt((n) => n + 1)}>
                  Riprova
                </button>
              </div>
            )}
          </div>
          <div className="codici__last" aria-live="polite">
            {notice && <p className="foto__note">{notice}</p>}
            {last && (
              <div className="foto__item codici__card">
                <span className="foto__item-text">
                  <span className={`foto__badge foto__badge--${TONE[last.status]}`}>{LABEL[last.status]}</span>
                  <span className="foto__item-title">{titleOf(last)}</span>
                  <span className="foto__item-sub">{sub(last)}</span>
                </span>
              </div>
            )}
            <button type="button" className="link-btn codici__type" onClick={() => setTyping(true)}>
              Non si legge? Scrivi il codice
            </button>
          </div>
          <footer className="foto__bar">
            <button type="button" className="btn btn--primary btn--block pressable" disabled={!items.length} onClick={() => setView('list')}>
              {items.length ? `Controlla ${pluralBooks(items.length)}` : 'Inquadra il primo libro'}
            </button>
          </footer>
        </>
      ) : (
        <>
          <header className="codici__top">
            <button type="button" className="codici__again" onClick={() => setView('scan')}>
              <Icon name="back" size={22} />
              Continua a inquadrare
            </button>
          </header>
          <div className="foto__intro">
            <h1>Controlla i libri</h1>
            <p>
              {items.length === 1 ? '1 codice letto' : `${items.length} codici letti`} · {ready.length} da aggiungere
            </p>
            {items.some((i) => i.status === 'offline') && (
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  const off = items.filter((i) => i.status === 'offline').map((i): ScanItem => ({ ...i, status: 'wait' }))
                  setItems((l) => l.map((i) => off.find((o) => o.isbn === i.isbn) ?? i))
                  off.forEach((i) => void resolve(i))
                }}
              >
                Riprova a cercare nei cataloghi
              </button>
            )}
          </div>
          <ul className="foto__list codici__list">
            {items.map((i) => (
              <li key={i.isbn} className={`foto__item foto__item--${TONE[i.status]}`}>
                <button
                  type="button"
                  className="foto__check pressable"
                  aria-pressed={i.selected}
                  aria-label={`${i.selected ? 'Togli' : 'Aggiungi'} ${titleOf(i)}`}
                  onClick={() => (scanReady(i) ? setItems((l) => l.map((x) => (x.isbn === i.isbn ? { ...x, selected: !x.selected } : x))) : setEditIsbn(i.isbn))}
                >
                  <Icon name="check" size={16} />
                </button>
                <button type="button" className="foto__item-body" onClick={() => setEditIsbn(i.isbn)}>
                  <span className="foto__item-text">
                    <span className={`foto__badge foto__badge--${TONE[i.status]}`}>{LABEL[i.status]}</span>
                    <span className="foto__item-title">{titleOf(i)}</span>
                    <span className="foto__item-sub">{sub(i)}</span>
                    {i.status === 'dup' && <span className="foto__item-note">Spuntalo solo se è un’altra copia.</span>}
                  </span>
                  <Icon name="chevron" size={18} />
                </button>
              </li>
            ))}
            {!items.length && <li className="foto__empty">Nessun libro nella lista.</li>}
          </ul>
          <footer className="foto__bar">
            <button type="button" className="btn btn--primary btn--block pressable" disabled={!ready.length || saving} onClick={save}>
              {ready.length ? `Aggiungi ${pluralBooks(ready.length)}` : 'Spunta i libri da aggiungere'}
            </button>
            <p className="foto__where-line">
              Tutti in {locationLabel(pos, units, rooms, { withSlot: false }) ?? 'Senza posizione'} ·{' '}
              <button type="button" className="link-btn" onClick={() => setPicker(true)}>
                Cambia
              </button>
            </p>
          </footer>
        </>
      )}

      <TypeSheet
        open={typing}
        onClose={() => setTyping(false)}
        onAdd={(code) => {
          add(code)
          setTyping(false)
        }}
      />
      <EditSheet
        item={editing}
        onClose={() => setEditIsbn(undefined)}
        onRemove={remove}
        onApply={async (title, author) => {
          if (!editing) return
          const next = await withDuplicate({ ...editing, title, author })
          setItems((l) => l.map((i) => (i.isbn === next.isbn ? next : i)))
          setEditIsbn(undefined)
        }}
      />
      <PositionPicker
        open={picker}
        value={pos}
        onClose={() => setPicker(false)}
        onConfirm={(p) => {
          const next = { unitId: p.unitId, cell: p.cell }
          setPos(next)
          setJsonPref('foto.pos', next)
          setPicker(false)
        }}
      />
    </div>
  )
}

function TypeSheet({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (code: string) => void }) {
  const [code, setCode] = useState('')
  const [wrong, setWrong] = useState(false)
  useEffect(() => {
    if (open) {
      setCode('')
      setWrong(false)
    }
  }, [open])
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Scrivi il codice"
      footer={
        <button type="button" className="btn btn--primary btn--block pressable" disabled={!code.trim()} onClick={() => (normalizeIsbn(code).valid ? onAdd(code) : setWrong(true))}>
          Cerca il libro
        </button>
      }
    >
      <label className="field">
        Codice ISBN
        <input
          className="input"
          value={code}
          onChange={(e) => {
            setCode(e.target.value)
            setWrong(false)
          }}
          placeholder="978…"
          autoComplete="off"
          aria-invalid={wrong}
        />
        {wrong ? <span className="field__error">Le cifre non tornano: ricontrolla il codice</span> : <span className="field__hint">È vicino al codice a barre o nelle prime pagine: 10 o 13 cifre</span>}
      </label>
    </Sheet>
  )
}

function EditSheet({ item, onClose, onApply, onRemove }: { item?: ScanItem; onClose: () => void; onApply: (title: string, author: string) => void; onRemove: (isbn: string) => void }) {
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  useEffect(() => {
    if (!item) return
    setTitle(item.title)
    setAuthor(item.author)
  }, [item?.isbn]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Sheet
      open={!!item}
      onClose={onClose}
      title="Titolo e autore"
      footer={
        <>
          <button type="button" className="btn btn--primary btn--block pressable" disabled={!title.trim() || !author.trim()} onClick={() => onApply(title.trim(), author.trim())}>
            Fatto
          </button>
          <button type="button" className="link-btn link-btn--danger" onClick={() => item && onRemove(item.isbn)}>
            Togli dalla lista
          </button>
        </>
      }
    >
      <div className="fix__manual">
        <label className="field">
          Titolo
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Il titolo del libro" />
        </label>
        <label className="field">
          Autore
          <input className="input" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Nome e cognome" />
        </label>
      </div>
    </Sheet>
  )
}
