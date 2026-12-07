import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/Sheet'
import { PositionPicker, type Position } from '../components/PositionPicker'
import { UnitGrid } from '../components/UnitGrid'
import { useToast } from '../components/Toast'
import { useBooks, useObjectUrl, useRooms, useUnits } from '../db/hooks'
import { findDuplicates, locationLabel } from '../db/books'
import { isReady, saveReviewItems, toReviewItems, type ReviewItem } from '../db/shelfImport'
import { analyzeShelf, type Analysis, type Deps, type Progress } from '../lib/shelf/analyze'
import type { Candidate } from '../lib/shelf/match'
import { getJsonPref, setJsonPref } from '../lib/prefs'
import { pluralBooks } from '../lib/text'
import './foto.css'

type Phase = 'where' | 'analyzing' | 'review' | 'saved'
type Tab = 'all' | 'chk' | 'dup'

const STATUS_LABEL: Record<ReviewItem['status'], string> = {
  ok: 'Trovato nel catalogo',
  chk: 'Da verificare',
  dup: 'Già in libreria',
  non: 'Non letto',
}

/** Per le prove: si può passare un'analisi finta al posto di quella vera. */
export function FotoPage({ deps }: { deps?: Deps } = {}) {
  const navigate = useNavigate()
  const toast = useToast()
  const rooms = useRooms()
  const units = useUnits()
  const books = useBooks()
  const [phase, setPhase] = useState<Phase>('where')
  const [pos, setPos] = useState<Position>(() => getJsonPref<Position>('foto.pos', {}))
  const [file, setFile] = useState<File>()
  const [progress, setProgress] = useState<Progress>({ step: 'prepare', done: 0, total: 1 })
  const [error, setError] = useState<string>()
  const [analysis, setAnalysis] = useState<Analysis>()
  const [items, setItems] = useState<ReviewItem[]>([])
  const [tab, setTab] = useState<Tab>('all')
  const [editId, setEditId] = useState<string>()
  const [globalPicker, setGlobalPicker] = useState(false)
  const [saved, setSaved] = useState<{ added: string[]; copies: number; items: ReviewItem[] }>()
  const [saving, setSaving] = useState(false)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController>(null)

  const fileUrl = useObjectUrl(file)
  const photoUrl = useObjectUrl(analysis?.photo)
  // I riquadri trovati restano visibili anche nei passi successivi dell'analisi.
  const [foundBoxes, setFoundBoxes] = useState<Progress['boxes']>()
  const [fileAspect, setFileAspect] = useState<number>()
  const counts = useMemo(() => {
    const c: Record<string, Record<string, number>> = {}
    for (const b of books ?? []) if (b.unitId && b.cell) ((c[b.unitId] ??= {})[b.cell] = (c[b.unitId][b.cell] ?? 0) + 1)
    return c
  }, [books])

  // La posizione salvata non esiste più (mobile tolto): si riparte da «senza posizione».
  useEffect(() => {
    if (units && pos.unitId && !units.some((u) => u.id === pos.unitId)) setPos({})
  }, [units, pos.unitId])

  useEffect(() => () => abortRef.current?.abort(), [])

  const whereLabel = locationLabel(pos, units, rooms, { withRoom: false, withSlot: false })
  const shortWhere = pos.cell ? `vano ${pos.cell}` : whereLabel ?? 'senza posizione'

  async function start(f: File) {
    setFile(f)
    setError(undefined)
    setPhase('analyzing')
    setJsonPref('foto.pos', pos)
    setProgress({ step: 'prepare', done: 0, total: 1 })
    setFoundBoxes(undefined)
    const ctrl = new AbortController()
    abortRef.current = ctrl
    try {
      const res = await analyzeShelf(f, {
        onProgress: (p) => {
          if (p.boxes) setFoundBoxes(p.boxes)
          setProgress(p)
        },
        signal: ctrl.signal,
        deps,
      })
      if (ctrl.signal.aborted) return
      if (!res.books.length) {
        setError('Non ho trovato titoli in questa foto. Avvicinati, tieni il telefono dritto e riprova.')
        return
      }
      setAnalysis(res)
      setItems(await toReviewItems(res.books, pos))
      setTab('all')
      // Un attimo per vedere l'ultimo passo completato.
      setTimeout(() => setPhase('review'), 500)
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      console.error(e)
      setError(
        navigator.onLine === false
          ? 'Senza internet non riesco a preparare il lettore la prima volta. Collegati e riprova.'
          : 'Qualcosa non ha funzionato nella lettura della foto. Riprova, magari con più luce.',
      )
    }
  }

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f) start(f)
  }

  function cancelAnalysis() {
    abortRef.current?.abort()
    setPhase('where')
    setFile(undefined)
  }

  const update = (id: string, patch: Partial<ReviewItem>) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)))

  async function save() {
    setSaving(true)
    try {
      const res = await saveReviewItems(items)
      setSaved({ ...res, items: items.filter((i) => i.selected && isReady(i)) })
      setPhase('saved')
    } catch (e) {
      console.error(e)
      toast('Non sono riuscito a salvare. Riprova.')
    } finally {
      setSaving(false)
    }
  }

  function again() {
    setFile(undefined)
    setAnalysis(undefined)
    setItems([])
    setSaved(undefined)
    setPhase('where')
  }

  // ————— 1. Dove sono i libri —————
  if (phase === 'where') {
    const hasStructure = (units?.length ?? 0) > 0
    return (
      <div className="foto page-enter">
        <header className="foto__top">
          <button type="button" className="foto__back" aria-label="Indietro" onClick={() => navigate('/aggiungi')}>
            <Icon name="back" size={22} />
          </button>
        </header>
        <div className="foto__intro">
          <h1>Fotografa un vano</h1>
          <p>Prima dimmi dove sono i libri: li metto tutti lì, e se serve li sposti uno per uno nella revisione.</p>
        </div>

        <div className="foto__where">
          {!hasStructure && <p className="foto__note">Non hai ancora mobili: i libri andranno in «Senza posizione». Puoi crearli da Profilo › Struttura della libreria.</p>}
          {rooms?.map((room) => {
            const roomUnits = units?.filter((u) => u.roomId === room.id) ?? []
            if (!roomUnits.length) return null
            const grids = roomUnits.filter((u) => u.kind !== 'mensola')
            const shelves = roomUnits.filter((u) => u.kind === 'mensola')
            return (
              <section key={room.id} className="foto__room" aria-label={room.name}>
                {grids.map((u) => (
                  <div key={u.id} className="foto__unit">
                    <h2>
                      {room.name} · {u.name}
                    </h2>
                    <UnitGrid unit={u} compact selected={pos.unitId === u.id ? pos.cell : undefined} onSelect={(cell) => setPos({ unitId: u.id, cell })} cellCounts={counts[u.id] ?? {}} />
                  </div>
                ))}
                {shelves.length > 0 && (
                  <div className="chips" role="group" aria-label={`Mensole in ${room.name}`}>
                    {shelves.map((u) => (
                      <button key={u.id} type="button" className="chip pressable" aria-pressed={pos.unitId === u.id} onClick={() => setPos({ unitId: u.id })}>
                        {u.name}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )
          })}
          <div className="chips">
            <button type="button" className="chip pressable" aria-pressed={!pos.unitId} onClick={() => setPos({})}>
              Senza posizione
            </button>
          </div>

          <div className="foto__tips">
            <Icon name="camera" size={24} />
            <div>
              <b>Per leggere bene i dorsi</b>
              <span>Un vano per foto, fino a una dozzina di libri. Buona luce, niente riflessi, scritte a fuoco.</span>
            </div>
          </div>
          <p className="foto__privacy">
            <Icon name="shield" size={16} />
            La foto resta sul tuo iPhone: le scritte le legge l’app. Su internet cerco solo le parole lette, nei cataloghi delle biblioteche italiane e di Open Library.
          </p>
        </div>

        <footer className="foto__bar">
          <button type="button" className="btn btn--primary btn--block pressable" onClick={() => cameraRef.current?.click()}>
            <Icon name="camera" size={20} />
            Fotografa {shortWhere}
          </button>
          <button type="button" className="link-btn foto__gallery" onClick={() => galleryRef.current?.click()}>
            Scegli una foto dalla galleria
          </button>
        </footer>
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={onPick} data-testid="foto-camera" />
        <input ref={galleryRef} type="file" accept="image/*" hidden onChange={onPick} data-testid="foto-galleria" />
      </div>
    )
  }

  // ————— 2. Analisi —————
  if (phase === 'analyzing') {
    const p = progress
    const order = ['prepare', 'spines', 'read', 'catalog', 'done']
    const at = order.indexOf(p.step)
    const boxes = foundBoxes
    const steps = [
      { t: 'Foto pronta', d: at > 0 ? 'Fatto' : 'Preparo la foto…', done: at > 0 },
      { t: 'Scritte trovate', d: at > 1 ? 'Fatto' : at === 1 ? 'Le cerco in tutta la foto · la prima volta scarico il lettore (17 MB)' : '', done: at > 1 },
      {
        t: 'Scritte lette',
        d: p.step === 'read' ? `${p.done} di ${p.total}` : at > 2 ? 'Fatto' : '',
        done: at > 2,
      },
      { t: 'Cercati nel catalogo', d: p.step === 'catalog' ? `${p.done} di ${p.total}` : at > 3 ? 'Fatto' : '', done: at > 3 },
    ]
    return (
      <div className="foto foto--dark-photo page-enter">
        <header className="form-bar">
          <button type="button" className="form-bar__btn" onClick={cancelAnalysis}>
            Annulla
          </button>
          <h1 className="form-bar__title">{error ? 'Foto' : 'Leggo i dorsi'}</h1>
          <span />
        </header>
        <div className="foto__photo-wrap">
          <div className="foto__photo" style={photoBox(fileAspect, '50dvh')}>
            {fileUrl && <img src={fileUrl} alt="La foto del vano" onLoad={(e) => setFileAspect(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)} />}
            {!error && <span className="foto__scan" aria-hidden="true" />}
            {boxes?.map((b, i) => (
              <span key={i} className="foto__box foto__box--found" style={{ left: `${b.x0 * 100}%`, width: `${(b.x1 - b.x0) * 100}%`, top: `${b.y0 * 100}%`, height: `${(b.y1 - b.y0) * 100}%`, animationDelay: `${i * 90}ms` }} aria-hidden="true" />
            ))}
          </div>
        </div>
        {error ? (
          <div className="foto__error" role="alert">
            <p>{error}</p>
            <button type="button" className="btn btn--primary btn--block pressable" onClick={() => cameraRef.current?.click()}>
              <Icon name="camera" size={20} />
              Rifai la foto
            </button>
            <button type="button" className="link-btn" onClick={cancelAnalysis}>
              Torna indietro
            </button>
          </div>
        ) : (
          <ol className="foto__steps" aria-live="polite">
            {steps.map((s, i) => (
              <li key={s.t} className={s.done ? 'is-done' : i === at || (i === 3 && at === 3) ? 'is-now' : ''}>
                <span className="foto__dot" aria-hidden="true">
                  {s.done ? <Icon name="check" size={14} /> : i === at ? <span className="foto__spin" /> : null}
                </span>
                <span>
                  <b>{s.t}</b>
                  {s.d && <small>{s.d}</small>}
                </span>
              </li>
            ))}
          </ol>
        )}
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={onPick} />
      </div>
    )
  }

  // ————— 4. Salvati —————
  if (phase === 'saved' && saved) {
    const n = saved.added.length
    const title = n && saved.copies ? `${pluralBooks(n)} e ${saved.copies === 1 ? '1 copia' : `${saved.copies} copie`} in più` : n ? `${n === 1 ? 'Aggiunto' : 'Aggiunti'} ${pluralBooks(n)}` : saved.copies ? `${saved.copies === 1 ? 'Aggiunta 1 copia' : `Aggiunte ${saved.copies} copie`}` : 'Nessun libro aggiunto'
    return (
      <div className="foto foto--saved page-enter">
        <div className="foto__done">
          <div className="foto__done-shelf" aria-hidden="true">
            {saved.items.slice(0, 12).map((i, k) => (
              <SpineThumb key={i.id} blob={i.crop} delay={k * 90} />
            ))}
            <span className="foto__done-plank" />
          </div>
          <h1>{title}</h1>
          <p>{whereLabel ? `In ${locationLabel(pos, units, rooms, { withSlot: false })}.` : 'Li trovi in «Senza posizione».'}</p>
          <div className="foto__done-actions">
            <button type="button" className="btn btn--primary btn--block pressable" onClick={() => navigate(saved.added[0] ? `/libreria?trova=${saved.added[0]}` : '/libreria')}>
              Vedi nella libreria
            </button>
            <button type="button" className="btn btn--secondary btn--block pressable" onClick={again}>
              <Icon name="camera" size={20} />
              Fotografa un altro vano
            </button>
          </div>
        </div>
      </div>
    )
  }

  // ————— 3. Revisione —————
  const selCount = items.filter((i) => i.selected && isReady(i)).length
  const nChk = items.filter((i) => i.status === 'chk' || i.status === 'non').length
  const nDup = items.filter((i) => i.status === 'dup').length
  const shown = items.filter((i) => tab === 'all' || (tab === 'chk' && (i.status === 'chk' || i.status === 'non')) || (tab === 'dup' && i.status === 'dup'))
  const editing = items.find((i) => i.id === editId)

  return (
    <div className="foto foto--review page-enter">
      <header className="form-bar">
        <button type="button" className="form-bar__btn" onClick={again}>
          Rifai
        </button>
        <h1 className="form-bar__title">Controlla i libri</h1>
        <button type="button" className="form-bar__btn form-bar__btn--strong" onClick={() => setItems((l) => l.map((i) => (isReady(i) ? { ...i, selected: true } : i)))}>
          Tutti
        </button>
      </header>
      <div className="foto__review-head">
        <p className="foto__meta">
          {pluralBooks(items.reduce((s, i) => s + i.copies, 0))} trovati · {selCount} da aggiungere
        </p>
        {analysis?.catalogOffline && <p className="foto__note">Il catalogo non risponde (manca internet?): scrivi tu titolo e autore, oppure riprova più tardi.</p>}
        <ReviewPhoto url={photoUrl} aspect={analysis?.aspect ?? 1} items={items} onOpen={setEditId} />
        <p className="foto__hint">Tocca un libro sulla foto per correggerlo</p>
        <div className="chip-row" role="tablist" aria-label="Mostra">
          {(
            [
              ['all', `Tutti ${items.length}`],
              ['chk', `Da verificare ${nChk}`],
              ['dup', `Già presenti ${nDup}`],
            ] as [Tab, string][]
          ).map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className="chip pressable" aria-pressed={tab === k} onClick={() => setTab(k)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <ul className="foto__list">
        {shown.map((i) => (
          <li key={i.id} className={`foto__item foto__item--${i.status}`}>
            <button
              type="button"
              className="foto__check pressable"
              aria-pressed={i.selected}
              aria-label={`${i.selected ? 'Togli' : 'Aggiungi'} il libro ${i.n}`}
              onClick={() => (isReady(i) ? update(i.id, { selected: !i.selected }) : setEditId(i.id))}
            >
              <Icon name="check" size={16} />
            </button>
            <button type="button" className="foto__item-body" onClick={() => setEditId(i.id)}>
              <SpineThumb blob={i.crop} label={String(i.n)} />
              <span className="foto__item-text">
                <span className={`foto__badge foto__badge--${i.status}`}>{STATUS_LABEL[i.status]}</span>
                <ItemTitle item={i} />
                {i.status === 'dup' && <span className="foto__item-note">{dupNote(i, books, units, rooms)}</span>}
                {i.copies > 1 && <span className="foto__item-note">{i.copies} copie nella foto: si salvano come {i.copies} copie.</span>}
              </span>
              <Icon name="chevron" size={18} />
            </button>
          </li>
        ))}
        {!shown.length && <li className="foto__empty">Niente qui.</li>}
      </ul>

      <footer className="foto__bar">
        <button type="button" className="btn btn--primary btn--block pressable" disabled={!selCount || saving} onClick={save}>
          {selCount ? `Aggiungi ${pluralBooks(selCount)}` : 'Spunta i libri da aggiungere'}
        </button>
        <p className="foto__where-line">
          Tutti in {locationLabel(pos, units, rooms, { withSlot: false }) ?? 'Senza posizione'} ·{' '}
          <button type="button" className="link-btn" onClick={() => setGlobalPicker(true)}>
            Cambia
          </button>
        </p>
      </footer>

      <EditSheet
        item={editing}
        onClose={() => setEditId(undefined)}
        onApply={async (patch) => {
          if (!editing) return
          let next: Partial<ReviewItem> = { ...patch }
          if (patch.title !== undefined && patch.author !== undefined && patch.title && patch.author) {
            const dups = await findDuplicates({ title: patch.title, author: patch.author })
            next = dups.length ? { ...next, status: 'dup', dupOfId: dups[0].id, selected: false } : { ...next, status: 'ok', dupOfId: undefined, selected: true }
          }
          update(editing.id, next)
          setEditId(undefined)
        }}
        onDrop={() => {
          if (editing) update(editing.id, { selected: false })
          setEditId(undefined)
        }}
      />
      <PositionPicker
        open={globalPicker}
        value={pos}
        onClose={() => setGlobalPicker(false)}
        onConfirm={(p) => {
          // Cambia la posizione dei libri che seguivano quella generale.
          setItems((l) => l.map((i) => (i.pos.unitId === pos.unitId && i.pos.cell === pos.cell ? { ...i, pos: p } : i)))
          setPos(p)
          setJsonPref('foto.pos', p)
          setGlobalPicker(false)
        }}
      />
    </div>
  )
}

/** La foto intera, senza tagli: alta al massimo `maxH`, e i riquadri cadono esattamente sui libri. */
function photoBox(aspect: number | undefined, maxH: string): React.CSSProperties {
  if (!aspect) return {}
  return { aspectRatio: String(aspect), height: `min(${maxH}, calc((100vw - 32px) / ${aspect.toFixed(4)}))`, width: 'auto', maxWidth: '100%', alignSelf: 'center', margin: '0 auto' }
}

function dupNote(i: ReviewItem, books: ReturnType<typeof useBooks>, units: ReturnType<typeof useUnits>, rooms: ReturnType<typeof useRooms>): string {
  const b = books?.find((x) => x.id === i.dupOfId)
  const where = b ? locationLabel(b, units, rooms, { withSlot: false }) : undefined
  return `È già in libreria${where ? `: ${where}` : ''}. Spuntalo solo se è una copia in più.`
}

function ItemTitle({ item: i }: { item: ReviewItem }) {
  if (isReady(i))
    return (
      <>
        <span className="foto__item-title">{i.title}</span>
        <span className="foto__item-sub">{i.author}</span>
      </>
    )
  if (i.status === 'non')
    return (
      <>
        <span className="foto__item-title foto__item-title--muted">Libro senza titolo</span>
        <span className="foto__item-sub">Tocca per scrivere titolo e autore</span>
      </>
    )
  return (
    <>
      <span className="foto__item-title foto__item-title--chk">Ho letto «{i.read}»</span>
      <span className="foto__item-sub">
        {i.proposals.length === 0 ? 'Niente nel catalogo · tocca per scrivere tu' : i.proposals.length === 1 ? '1 proposta dal catalogo · tocca per scegliere' : `${i.proposals.length} proposte dal catalogo · tocca per scegliere`}
      </span>
    </>
  )
}

function SpineThumb({ blob, label, delay }: { blob: Blob; label?: string; delay?: number }) {
  const url = useObjectUrl(blob)
  return (
    <span className="foto__thumb" style={delay != null ? { animationDelay: `${delay}ms` } : undefined}>
      {url && <img src={url} alt="" />}
      {label && <b>{label}</b>}
    </span>
  )
}

/** La foto con i riquadri numerati: toccandone uno si apre la correzione. */
function ReviewPhoto({ url, aspect, items, onOpen }: { url?: string; aspect: number; items: ReviewItem[]; onOpen: (id: string) => void }) {
  return (
    <div className="foto__photo foto__photo--review" style={photoBox(aspect, '34dvh')}>
      {url && <img src={url} alt="La foto del vano con i libri numerati" />}
      {items.flatMap((i) =>
        i.boxes.map((b, k) => (
          <button
            key={`${i.id}-${k}`}
            type="button"
            className={`foto__box foto__box--${i.status}${i.selected ? ' is-on' : ''}`}
            style={{ left: `${b.x0 * 100}%`, width: `${(b.x1 - b.x0) * 100}%`, top: `${b.y0 * 100}%`, height: `${(b.y1 - b.y0) * 100}%` }}
            aria-label={`Libro ${i.n}: ${isReady(i) ? i.title : STATUS_LABEL[i.status]}`}
            onClick={() => onOpen(i.id)}
          >
            <b>{i.n}</b>
          </button>
        )),
      )}
    </div>
  )
}

type Choice = { kind: 'cand'; idx: number } | { kind: 'manual' } | { kind: 'keep' }

/** Foglio per correggere un libro: proposte del catalogo, oppure titolo e autore scritti a mano. */
function EditSheet({ item, onClose, onApply, onDrop }: { item?: ReviewItem; onClose: () => void; onApply: (p: Partial<ReviewItem>) => void; onDrop: () => void }) {
  const rooms = useRooms()
  const units = useUnits()
  const [choice, setChoice] = useState<Choice>({ kind: 'keep' })
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [pos, setPos] = useState<Position>({})
  const [picker, setPicker] = useState(false)
  const lastItem = useRef<ReviewItem>(undefined)
  if (item) lastItem.current = item
  const it = item ?? lastItem.current

  useEffect(() => {
    if (!item) return
    setPos(item.pos)
    // Da scrivere a mano: si parte dalle parole lette, da correggere.
    setTitle(item.title || item.guess?.title || '')
    setAuthor(item.author || item.guess?.author || '')
    if (isReady(item)) setChoice({ kind: 'keep' })
    else if (item.proposals.length) setChoice({ kind: 'cand', idx: 0 })
    else setChoice({ kind: 'manual' })
  }, [item?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const cands: Candidate[] = it ? it.proposals.filter((c) => !(isReady(it) && c.title === it.title && c.author === it.author)) : []
  const cropUrl = useObjectUrl(it?.crop)

  function apply() {
    if (!it) return
    const base: Partial<ReviewItem> = { pos }
    if (choice.kind === 'cand') {
      const c = cands[choice.idx]
      onApply({ ...base, title: c.title, author: c.author, key: c.key })
    } else if (choice.kind === 'manual') {
      if (!title.trim() || !author.trim()) {
        onApply(base)
        return
      }
      onApply({ ...base, title: title.trim(), author: author.trim() })
    } else onApply(base)
  }

  const manualIncomplete = choice.kind === 'manual' && (!title.trim() || !author.trim())

  return (
    <>
      <Sheet
        open={!!item}
        onClose={onClose}
        title={it ? `Libro ${it.n}` : 'Libro'}
        footer={
          <>
            <button type="button" className="btn btn--primary btn--block pressable" onClick={apply}>
              {manualIncomplete ? 'Fatto (lo completo dopo)' : 'Fatto'}
            </button>
            <button type="button" className="link-btn link-btn--danger" onClick={onDrop}>
              Lascialo fuori
            </button>
          </>
        }
      >
        {it && (
          <div className="fix">
            <div className="fix__read">
              <span className="fix__crop">{cropUrl && <img src={cropUrl} alt="Il dorso nella foto" />}</span>
              <div>
                <span className={`foto__badge foto__badge--${it.status}`}>{STATUS_LABEL[it.status]}</span>
                {it.read ? (
                  <>
                    <small>Sul dorso ho letto</small>
                    <b className="fix__text">«{it.read}»</b>
                  </>
                ) : (
                  <small>Nessuna scritta leggibile sul dorso.</small>
                )}
              </div>
            </div>

            <div className="fix__options" role="radiogroup" aria-label="Quale libro è">
              {isReady(it) && (
                <Option on={choice.kind === 'keep'} onPick={() => setChoice({ kind: 'keep' })} title={it.title} sub={it.author} />
              )}
              {cands.length > 0 && <p className="fix__label">{isReady(it) ? 'Oppure, dal catalogo' : 'Nel catalogo ho trovato'}</p>}
              {cands.map((c, idx) => (
                <Option key={c.key} on={choice.kind === 'cand' && choice.idx === idx} onPick={() => setChoice({ kind: 'cand', idx })} title={c.title} sub={c.author} />
              ))}
              <Option on={choice.kind === 'manual'} onPick={() => setChoice({ kind: 'manual' })} title={cands.length || isReady(it) ? 'Nessuno di questi' : 'Scrivo io'} sub="Scrivo io titolo e autore" />
            </div>

            {choice.kind === 'manual' && (
              <div className="fix__manual">
                <label className="field">
                  Titolo
                  <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Il titolo del libro" />
                </label>
                <label className="field">
                  Autore
                  <input className="input" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Nome e cognome" />
                </label>
                {title.trim() && author.trim() && (
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => {
                      setTitle(author)
                      setAuthor(title)
                    }}
                  >
                    Scambia titolo e autore
                  </button>
                )}
              </div>
            )}

            <button type="button" className="fix__pos pressable" onClick={() => setPicker(true)}>
              <span>
                <small>Posizione</small>
                <b>{locationLabel(pos, units, rooms, { withSlot: false }) ?? 'Senza posizione'}</b>
              </span>
              <span className="fix__change">Cambia</span>
            </button>
          </div>
        )}
      </Sheet>
      <PositionPicker
        open={picker}
        value={pos}
        onClose={() => setPicker(false)}
        onConfirm={(p) => {
          setPos(p)
          setPicker(false)
        }}
      />
    </>
  )
}

function Option({ on, onPick, title, sub }: { on: boolean; onPick: () => void; title: string; sub: string }) {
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
