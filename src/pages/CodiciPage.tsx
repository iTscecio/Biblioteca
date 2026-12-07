import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { BarcodeCamera } from '../components/BarcodeCamera'
import { Chips } from '../components/Chips'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/Sheet'
import type { Position } from '../components/PositionPicker'
import { countBooks, placeName, ShelfSheet, validPos } from '../components/ShelfSheet'
import { useToast } from '../components/Toast'
import { useBooks, useRooms, useUnits } from '../db/hooks'
import { locationLabel, unitCells } from '../db/books'
import { ageOf, genreOf, isClub, newScan, NO_BULK, resolveScan, saveScans, scanDetails, scanReady, withDuplicate, type Bulk, type ScanItem } from '../db/codici'
import type { Room, Unit } from '../db/types'
import { isClubCode, normalizeIsbn } from '../lib/isbn'
import { AGE_PRESETS, ageText, BASE_GENRES } from '../lib/presets'
import { getJsonPref, setJsonPref } from '../lib/prefs'
import { pluralBooks } from '../lib/text'
import { zoomOut } from '../lib/zoom'
import { ClubSheet } from './ClubSheet'
import './foto.css'
import './codici.css'

const LABEL: Record<ScanItem['status'], string> = { wait: 'Lo cerco…', ok: 'Trovato', dup: 'Già in libreria', none: 'Non è nei cataloghi', offline: 'Cataloghi non raggiungibili', club: 'Edizione club' }
const TONE: Record<ScanItem['status'], string> = { wait: 'non', ok: 'ok', dup: 'dup', none: 'chk', offline: 'chk', club: 'chk' }
const SAVED = 'codici.lista'
const BULK = 'codici.tutti'
const AGES = AGE_PRESETS.map((a) => a.label)

/** Chi si sta mettendo a posto: i prossimi libri da leggere oppure alcuni già letti. */
type Moving = 'start' | 'next' | string[]

export function CodiciPage() {
  const navigate = useNavigate()
  const { state } = useLocation()
  const toast = useToast()
  const rooms = useRooms()
  const units = useUnits()
  const books = useBooks()
  const [view, setView] = useState<'scan' | 'list'>('scan')
  const [pos, setPos] = useState<Position>(() => getJsonPref<Position>('foto.pos', {}))
  // La lista resta salvata: se l'iPhone chiude l'app a metà, si riprende da qui.
  const [items, setItems] = useState<ScanItem[]>(() => getJsonPref<ScanItem[]>(SAVED, []).map((i) => ({ ...i, pos: i.pos ?? getJsonPref<Position>('foto.pos', {}) })))
  const [bulk, setBulkState] = useState<Bulk>(() => getJsonPref<Bulk>(BULK, NO_BULK))
  const [bulkSheet, setBulkSheet] = useState<'genre' | 'age'>()
  const [lastIsbn, setLastIsbn] = useState<string>()
  const [notice, setNotice] = useState<string>()
  // Ogni volta si parte scegliendo il ripiano, così non ci si dimentica (IMPR-029).
  const [moving, setMoving] = useState<Moving | undefined>('start')
  const [shown, setShown] = useState<Moving>('start')
  if (moving && moving !== shown) setShown(moving)
  const shelfNow = useRef(pos)
  const [typing, setTyping] = useState(false)
  const [editIsbn, setEditIsbn] = useState<string>()
  const [saving, setSaving] = useState(false)
  /** Ricerche di genere e pagine in corso. */
  const details = useRef(new Map<string, Promise<void>>())
  const latest = useRef(items)
  const seen = useRef(new Set(items.map((i) => i.isbn)))

  useEffect(() => {
    latest.current = items
    setJsonPref(SAVED, items)
  }, [items])
  const setBulk = (b: Bulk) => {
    setBulkState(b)
    setJsonPref(BULK, b)
  }

  // Genere e pagine arrivano dopo il titolo, uno alla volta, senza far aspettare.
  useEffect(() => {
    for (const i of items) {
      const key = `${i.isbn}|${i.title}|${i.author}`
      if (i.status !== 'ok' || i.detailed || !scanReady(i) || details.current.has(key)) continue
      const job = scanDetails(i)
        .catch(() => ({ detailed: true }))
        .then((d) => setItems((l) => l.map((x) => (x.isbn === i.isbn && x.title === i.title && x.author === i.author ? { ...x, ...d } : x))))
        .finally(() => details.current.delete(key))
      details.current.set(key, job)
    }
  }, [items])
  useEffect(() => {
    if (units) setPos((p) => validPos(p, units))
  }, [units])
  useEffect(() => {
    shelfNow.current = pos
  }, [pos])
  useEffect(() => {
    window.scrollTo?.(0, 0)
  }, [view])
  // Senza mobili non c'è niente da scegliere.
  useEffect(() => {
    if (units?.length === 0) setMoving((m) => (m === 'start' ? undefined : m))
  }, [units])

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
      if (!valid || !(/^97[89]/.test(value) || isClubCode(value))) {
        setNotice('Questo non è il codice di un libro: cerca quello che comincia con 978 o 979.')
        return
      }
      setNotice(undefined)
      setLastIsbn(value)
      if (seen.current.has(value)) return
      seen.current.add(value)
      const item = newScan(value, shelfNow.current)
      setItems((l) => [item, ...l])
      void resolve(item)
    },
    [resolve],
  )

  const where = (id?: string) => {
    const b = books?.find((x) => x.id === id)
    return b ? (locationLabel(b, units, rooms, { withSlot: false }) ?? 'senza posizione') : undefined
  }
  const sub = (i: ScanItem) => {
    if (i.status === 'wait') return `Codice ${i.isbn}`
    if (i.status === 'dup') return `Ce l’hai: ${where(i.dupOfId) ?? 'in libreria'}`
    if (scanReady(i)) return [i.author, i.publisher, i.year].filter(Boolean).join(' · ')
    if (i.status === 'club') return view === 'scan' ? 'Alla fine troviamo il titolo dalla copertina' : 'Tocca per trovare il titolo: il codice è già salvato'
    return i.status === 'offline' ? 'Riprova più tardi oppure scrivi titolo e autore' : 'Scrivi titolo e autore: il codice è già salvato'
  }
  const titleOf = (i: ScanItem) => i.title || (i.status === 'wait' ? 'Un attimo…' : i.status === 'club' ? 'Edizione club da completare' : 'Libro da completare')
  const extra = (i: ScanItem) => {
    if (i.status !== 'ok' || !scanReady(i)) return ''
    const age = ageOf(i, bulk)
    return [genreOf(i, bulk) || (i.detailed ? 'Genere da scegliere' : 'Cerco il genere…'), age && ageText(age), i.pages && `${i.pages} pagine`].filter(Boolean).join(' · ')
  }
  const remove = (isbn: string) => {
    seen.current.delete(isbn)
    setItems((l) => l.filter((i) => i.isbn !== isbn))
    setEditIsbn(undefined)
  }
  const last = items.find((i) => i.isbn === lastIsbn) ?? items[0]
  const ready = items.filter((i) => i.selected && scanReady(i))
  const placeOf = (i: ScanItem) => validPos(i.pos, units)
  const counts = countBooks([...(books ?? []), ...items.filter((i) => i.status !== 'dup').map(placeOf)])
  // Nella lista i libri sono divisi per ripiano; quelli già in libreria stanno in fondo.
  const groups = new Map<string, { title: string; sub?: string; items: ScanItem[]; dup: boolean }>()
  for (const i of [...items.filter((x) => x.status !== 'dup'), ...items.filter((x) => x.status === 'dup')]) {
    const dup = i.status === 'dup'
    const p = placeOf(i)
    const key = dup ? 'dup' : `${p.unitId ?? ''}|${p.cell ?? ''}`
    const g = groups.get(key) ?? { ...(dup ? { title: 'Già in libreria' } : placeName(p, units, rooms)), items: [], dup }
    g.items.push(i)
    groups.set(key, g)
  }
  const back = () => ((state as { from?: string } | null)?.from === 'card' ? zoomOut('codici', () => navigate(-1)) : navigate('/aggiungi'))
  const editing = items.find((i) => i.isbn === editIsbn)

  async function save() {
    setSaving(true)
    try {
      // Si aspetta qualche secondo il genere dei libri appena letti, ma senza bloccare il salvataggio.
      await Promise.race([Promise.all(details.current.values()), new Promise((r) => setTimeout(r, 6000))])
      await new Promise((r) => setTimeout(r, 50))
      const { added, copies } = await saveScans(
        latest.current.map((i) => ({ ...i, pos: validPos(i.pos, units) })),
        bulk,
      )
      setBulk(NO_BULK)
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

  const choose = (p: Position) => {
    shelfNow.current = p
    setPos(p)
    setJsonPref('foto.pos', p)
  }

  return (
    <div className="foto codici">
      {view === 'scan' ? (
        <>
          <header className="codici__top codici__top--scan">
            <button type="button" className="foto__back" aria-label="Indietro" onClick={back}>
              <Icon name="back" size={22} />
            </button>
            <h1>Inquadra i codici</h1>
          </header>
          <ShelfBar pos={pos} units={units} rooms={rooms} counts={counts} onCell={(cell) => choose({ unitId: pos.unitId, cell })} onOther={() => setMoving('next')} />
          {moving === 'start' ? (
            <div className="codici__camera" />
          ) : (
            <BarcodeCamera onCode={add} flash={lastIsbn} tone={last && lastIsbn ? TONE[last.status] : 'idle'} paused={!!moving || typing} />
          )}
          <div className="codici__last" aria-live="polite">
            {notice && <p className="foto__note">{notice}</p>}
            {last && (
              <div className="foto__item codici__card">
                <span className="foto__item-text">
                  <span className={`foto__badge foto__badge--${TONE[last.status]}`}>{LABEL[last.status]}</span>
                  <span className="foto__item-title">{titleOf(last)}</span>
                  <span className="foto__item-sub">{sub(last)}</span>
                </span>
                {last.status !== 'dup' && (
                  <button type="button" className="codici__tag pressable" aria-label={`Sposta: ora è in ${placeName(placeOf(last), units, rooms).title}`} onClick={() => setMoving([last.isbn])}>
                    {placeName(placeOf(last), units, rooms).title}
                  </button>
                )}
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
          {!!items.length && (
            <section className="codici__bulk" aria-label="Per tutti i libri spuntati">
              <h2>Per tutti i libri spuntati</h2>
              <div>
                <button type="button" className="pressable" onClick={() => setBulkSheet('genre')}>
                  <small>Genere</small>
                  {bulk.genre || 'Dal catalogo'}
                </button>
                <button type="button" className="pressable" onClick={() => setBulkSheet('age')}>
                  <small>Età</small>
                  {bulk.age ? ageText(bulk.age) : 'Nessuna'}
                </button>
              </div>
            </section>
          )}
          {[...groups].map(([key, g]) => (
            <section key={key} className="codici__group" aria-label={g.title}>
              <header className={`codici__plank${g.dup ? ' codici__plank--dup' : ''}`}>
                <span>
                  <h2>{g.title}</h2>
                  <small>{[pluralBooks(g.items.length), g.sub].filter(Boolean).join(' · ')}</small>
                </span>
                {!g.dup && !!units?.length && (
                  <button type="button" className="pressable" aria-label={`Sposta i libri di ${g.title}`} onClick={() => setMoving(g.items.map((i) => i.isbn))}>
                    Sposta
                  </button>
                )}
              </header>
              <ul className="foto__list codici__list">
            {g.items.map((i) => (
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
                    {extra(i) && <span className="codici__extra">{extra(i)}</span>}
                    {i.status === 'dup' && <span className="foto__item-note">Spuntalo solo se è un’altra copia.</span>}
                  </span>
                  <Icon name="chevron" size={18} />
                </button>
              </li>
            ))}
              </ul>
            </section>
          ))}
          {!items.length && <p className="foto__empty">Nessun libro nella lista.</p>}
          <footer className="foto__bar">
            <button type="button" className="btn btn--primary btn--block pressable" disabled={!ready.length || saving} onClick={save}>
              {saving ? 'Salvo…' : ready.length ? `Aggiungi ${pluralBooks(ready.length)}` : 'Spunta i libri da aggiungere'}
            </button>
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
      <Sheet open={!!bulkSheet} onClose={() => setBulkSheet(undefined)} title={bulkSheet === 'age' ? 'Età per tutti' : 'Genere per tutti'}>
        <div className="fix__manual">
          <p className="codici__help">{bulkSheet === 'age' ? 'Vale per i libri spuntati. Se uno è diverso, toccalo nella lista.' : 'Vale per i libri spuntati. «Dal catalogo» lascia a ognuno il suo.'}</p>
          {bulkSheet === 'age' ? (
            <Chips label="Età" options={['', ...AGES]} empty="Nessuna" value={bulk.age} onPick={(age) => setBulk({ ...bulk, age })} />
          ) : (
            <Chips label="Genere" options={['', ...BASE_GENRES]} empty="Dal catalogo" value={bulk.genre} onPick={(genre) => setBulk({ ...bulk, genre })} />
          )}
        </div>
      </Sheet>
      <ClubSheet
        item={editing && isClub(editing) && !scanReady(editing) ? editing : undefined}
        onClose={() => setEditIsbn(undefined)}
        onRemove={remove}
        onApply={async (title, author) => {
          if (!editing) return
          const next = await withDuplicate({ ...editing, title, author })
          setItems((l) => l.map((i) => (i.isbn === next.isbn ? next : i)))
          setEditIsbn(undefined)
          if (next.status === 'dup') toast('Ce l’hai già: ora riconosco il suo codice')
        }}
      />
      <EditSheet
        item={editing && isClub(editing) && !scanReady(editing) ? undefined : editing}
        bulk={bulk}
        onMove={(isbn) => setMoving([isbn])}
        place={editing && editing.status !== 'dup' && units?.length ? placeName(placeOf(editing), units, rooms).title : undefined}
        onClose={() => setEditIsbn(undefined)}
        onRemove={remove}
        onApply={async (title, author, own) => {
          if (!editing) return
          const changed = title !== editing.title || author !== editing.author
          // Titolo cambiato: il genere trovato prima non vale più.
          const next = changed ? await withDuplicate({ ...editing, ...own, title, author, genre: undefined, detailed: false }) : { ...editing, ...own }
          setItems((l) => l.map((i) => (i.isbn === next.isbn ? next : i)))
          setEditIsbn(undefined)
        }}
      />
      <ShelfSheet
        open={!!moving && !!units}
        units={units}
        rooms={rooms}
        title={Array.isArray(shown) ? (shown.length === 1 ? 'Dove va questo libro?' : `Dove vanno ${pluralBooks(shown.length)}?`) : 'Quale ripiano riempi?'}
        verb={Array.isArray(shown) ? 'Metti' : 'Riempi'}
        hint={shown === 'start' && pos.unitId ? `L’ultima volta: ${placeName(pos, units, rooms).title}.` : undefined}
        value={Array.isArray(moving) ? validPos(items.find((i) => i.isbn === moving[0])?.pos, units) : validPos(pos, units)}
        counts={counts}
        onClose={() => setMoving(undefined)}
        onConfirm={(p) => {
          if (Array.isArray(moving)) setItems((l) => l.map((i) => (moving.includes(i.isbn) ? { ...i, pos: p } : i)))
          else choose(p)
          setMoving(undefined)
        }}
      />
    </div>
  )
}

type BarProps = { pos: Position; units?: Unit[]; rooms?: Room[]; counts: Map<string, number>; onCell: (cell: string) => void; onOther: () => void }

/** Il ripiano che stai riempiendo, in grande, con gli altri vani a un tocco (IMPR-029). */
function ShelfBar({ pos, units, rooms, counts, onCell, onOther }: BarProps) {
  const unit = units?.find((u) => u.id === pos.unitId)
  const cells = unit ? unitCells(unit) : []
  const name = placeName(pos, units, rooms)
  const on = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    on.current?.scrollIntoView?.({ inline: 'center', block: 'nearest' })
  }, [pos.unitId, pos.cell])
  return (
    <section className="shelf-bar" aria-label="Ripiano">
      <div className="shelf-bar__head">
        <div aria-live="polite">
          <small>Stai riempiendo</small>
          <b key={`${pos.unitId}-${pos.cell}`} className={name.title.length > 9 ? 'is-long' : undefined}>
            {name.title}
          </b>
          {name.sub && <span>{name.sub}</span>}
        </div>
        {!!units?.length && (
          <button type="button" className="shelf-bar__other pressable" onClick={onOther}>
            {unit ? 'Altro mobile' : 'Scegli'}
          </button>
        )}
      </div>
      {cells.length > 1 && (
        <div className="shelf-bar__cells" role="radiogroup" aria-label="Vano">
          {cells.map((c) => {
            const n = counts.get(`${pos.unitId}|${c}`) ?? 0
            return (
              <button key={c} ref={c === pos.cell ? on : undefined} type="button" role="radio" aria-checked={c === pos.cell} aria-label={`Vano ${c}, ${n ? pluralBooks(n) : 'vuoto'}`} className="shelf-cell" onClick={() => onCell(c)}>
                {c}
                <small>{n || 'vuoto'}</small>
              </button>
            )
          })}
        </div>
      )}
    </section>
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

const SHORT_GENRES = ['Narrativa', 'Gialli', 'Fantasy', 'Classici', 'Ragazzi']

type EditProps = { item?: ScanItem; bulk: Bulk; place?: string; onMove: (isbn: string) => void; onClose: () => void; onApply: (title: string, author: string, own: Pick<ScanItem, 'ownGenre' | 'ownAge'>) => void; onRemove: (isbn: string) => void }

function EditSheet({ item, bulk, place, onMove, onClose, onApply, onRemove }: EditProps) {
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  // undefined = non toccato: resta quello del catalogo o quello scelto per tutti.
  const [genre, setGenre] = useState<string>()
  const [age, setAge] = useState<string>()
  const [all, setAll] = useState(false)
  useEffect(() => {
    if (!item) return
    setTitle(item.title)
    setAuthor(item.author)
    setGenre(item.ownGenre)
    setAge(item.ownAge)
    setAll(false)
  }, [item?.isbn]) // eslint-disable-line react-hooks/exhaustive-deps
  const shownGenre = genre ?? (item ? genreOf({ ...item, ownGenre: undefined }, bulk) : '')
  const shownAge = age ?? (item ? ageOf({ ...item, ownAge: undefined }, bulk) : '')
  const base = all ? BASE_GENRES : SHORT_GENRES
  return (
    <Sheet
      open={!!item}
      onClose={onClose}
      title="Correggi il libro"
      footer={
        <>
          <button type="button" className="btn btn--primary btn--block pressable" disabled={!title.trim() || !author.trim()} onClick={() => onApply(title.trim(), author.trim(), { ownGenre: genre, ownAge: age })}>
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
        {item && place && (
          <div className="field">
            Ripiano
            <button type="button" className="codici__place pressable" onClick={() => onMove(item.isbn)}>
              <span>{place}</span>
              <b>Sposta</b>
            </button>
          </div>
        )}
        {item?.status !== 'dup' && (
          <>
            <div className="field">
              Genere
              <Chips label="Genere" options={shownGenre && !base.includes(shownGenre) ? [shownGenre, ...base] : base} value={shownGenre} onPick={setGenre} />
              {!all && (
                <button type="button" className="link-btn codici__more" onClick={() => setAll(true)}>
                  Altri generi
                </button>
              )}
              <span className="field__hint">Il catalogo spesso dice solo «Narrativa»: gialli e fantasy li scegli tu.</span>
            </div>
            <div className="field">
              Età
              <Chips label="Età" options={AGES} value={shownAge} onPick={setAge} />
            </div>
          </>
        )}
      </div>
    </Sheet>
  )
}
