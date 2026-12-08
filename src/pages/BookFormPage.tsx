import { AGE_PRESETS, BASE_GENRES } from '../lib/presets'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { BookCover } from '../components/BookCover'
import { Icon } from '../components/Icon'
import { PlacedScene } from '../components/PlacedScene'
import { PositionPicker, type Position } from '../components/PositionPicker'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { addBook, addCopy, findDuplicates, locationLabel, saveCover, updateBook, validateBook, type BookErrors } from '../db/books'
import { useBook, useBooks, useObjectUrl, useRooms, useUnits } from '../db/hooks'
import { READING_LABELS, type Book, type BookInput, type ReadingStatus } from '../db/types'
import { compressImage } from '../lib/image'
import { canAnimate } from '../lib/motion'
import { zoomOut } from '../lib/zoom'
import { formatIsbn } from '../lib/isbn'
import './form.css'


/** Dati già trovati (per esempio dal codice a barre) con cui aprire il modulo di un libro nuovo. */
export type FormPrefill = Partial<Pick<Book, 'title' | 'author' | 'publisher' | 'genre' | 'isbn' | 'clubCode' | 'year' | 'pages'>>
type FormState = { from?: string; book?: FormPrefill } | null

type Draft = {
  title: string
  author: string
  publisher: string
  genre: string
  isbn: string
  year: string
  pages: string
  ageMin: string
  ageMax: string
  readingStatus?: ReadingStatus
  notes: string
  position: Position
  coverId?: string
}

const EMPTY: Draft = { title: '', author: '', publisher: '', genre: '', isbn: '', year: '', pages: '', ageMin: '', ageMax: '', notes: '', position: {} }

const toNum = (s: string) => {
  const t = s.trim()
  if (!t) return undefined
  const n = Number(t)
  return Number.isFinite(n) ? n : NaN
}

function fromBook(b: Omit<Book, 'id' | 'copies' | 'createdAt' | 'updatedAt'>): Draft {
  return {
    title: b.title,
    author: b.author,
    publisher: b.publisher ?? '',
    genre: b.genre ?? '',
    isbn: b.isbn ? formatIsbn(b.isbn) : '',
    year: b.year?.toString() ?? '',
    pages: b.pages?.toString() ?? '',
    ageMin: b.ageMin?.toString() ?? '',
    ageMax: b.ageMax?.toString() ?? '',
    readingStatus: b.readingStatus,
    notes: b.notes ?? '',
    position: { unitId: b.unitId, cell: b.cell, slot: b.slot },
    coverId: b.coverId,
  }
}

export function BookFormPage() {
  const { id } = useParams()
  const editing = !!id
  const existing = useBook(id)
  const books = useBooks()
  const units = useUnits()
  const rooms = useRooms()
  const navigate = useNavigate()
  const toast = useToast()

  const { state } = useLocation() as { state: FormState }
  const prefill = editing ? undefined : state?.book
  const [draft, setDraft] = useState<Draft>(() => (prefill ? fromBook({ title: '', author: '', ...prefill }) : EMPTY))
  const [loaded, setLoaded] = useState(!editing)
  const [errors, setErrors] = useState<BookErrors>({})
  const [newCover, setNewCover] = useState<Blob | null>(null)
  const [coverRemoved, setCoverRemoved] = useState(false)
  const [coverBusy, setCoverBusy] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [customAge, setCustomAge] = useState(false)
  const [dupes, setDupes] = useState<Book[]>([])
  const [saving, setSaving] = useState(false)
  const [placed, setPlaced] = useState<string>()
  const fileRef = useRef<HTMLInputElement>(null)
  const newCoverUrl = useObjectUrl(newCover ?? undefined)

  useEffect(() => {
    if (editing && existing && !loaded) {
      const d = fromBook(existing)
      setDraft(d)
      setCustomAge(!!(d.ageMin || d.ageMax) && !AGE_PRESETS.some((p) => String(p.min ?? '') === d.ageMin && String(p.max ?? '') === d.ageMax))
      setLoaded(true)
    }
  }, [editing, existing, loaded])

  // Il colore della copertina cambia solo quando ti fermi, non a ogni lettera.
  const [coverTitle, setCoverTitle] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setCoverTitle(draft.title.trim()), 450)
    return () => clearTimeout(t)
  }, [draft.title])

  const genres = useMemo(() => {
    const set = new Set(BASE_GENRES)
    books?.forEach((b) => b.genre && set.add(b.genre))
    return [...set].sort((a, b) => a.localeCompare(b, 'it'))
  }, [books])

  if (editing && existing === null) {
    return (
      <div className="form-page">
        <p className="form-missing">Questo libro non c’è più.</p>
        <button type="button" className="btn btn--primary" onClick={() => navigate('/libreria', { replace: true })}>
          Vai alla libreria
        </button>
      </div>
    )
  }

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    if (errors[key as keyof BookErrors]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const toInput = (coverId?: string): BookInput => ({
    title: draft.title,
    author: draft.author,
    publisher: draft.publisher,
    genre: draft.genre,
    isbn: draft.isbn,
    year: toNum(draft.year),
    pages: toNum(draft.pages),
    ageMin: toNum(draft.ageMin),
    ageMax: toNum(draft.ageMax),
    readingStatus: draft.readingStatus,
    notes: draft.notes,
    unitId: draft.position.unitId,
    cell: draft.position.cell,
    slot: draft.position.slot,
    coverId,
    copies: existing?.copies,
    ...(prefill?.clubCode ? { clubCode: prefill.clubCode } : {}),
  })

  const { warnings } = validateBook(toInput())

  async function onPickCover(file: File | undefined) {
    if (!file) return
    setCoverBusy(true)
    try {
      setNewCover(await compressImage(file))
      setCoverRemoved(false)
    } catch {
      toast('Non è stato possibile leggere la foto: prova con un’altra')
    } finally {
      setCoverBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function persist() {
    setSaving(true)
    try {
      let coverId = coverRemoved ? undefined : draft.coverId
      if (newCover) coverId = await saveCover(newCover)
      const input = toInput(coverId)
      if (editing && id) {
        await updateBook(id, input)
        toast('Modifiche salvate')
        navigate(`/libro/${id}`, { replace: true })
      } else {
        const newId = await addBook(input)
        // Il libro è già salvato: la scenetta è solo da guardare (IMPR-030).
        if (canAnimate()) setPlaced(newId)
        else {
          toast('Libro aggiunto alla libreria')
          navigate(`/libro/${newId}`, { replace: true })
        }
      }
    } catch {
      toast('Qualcosa non ha funzionato: il libro non è stato salvato')
    } finally {
      setSaving(false)
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const input = toInput()
    const { errors: errs } = validateBook(input)
    if (Object.values(errs).some(Boolean)) {
      setErrors(errs)
      const first = Object.keys(errs)[0]
      document.getElementById(`f-${first}`)?.focus()
      return
    }
    const found = await findDuplicates(input, id)
    if (found.length > 0) {
      setDupes(found)
      return
    }
    await persist()
  }

  const cancel = () => {
    if (state?.from === 'card') zoomOut('mano', () => navigate(-1))
    else if (window.history.length > 1) navigate(-1)
    else navigate('/')
  }

  const ageSelected = AGE_PRESETS.find((p) => String(p.min ?? '') === draft.ageMin && String(p.max ?? '') === draft.ageMax)
  const coverPreview = { title: draft.title || 'Titolo', author: draft.author || 'Autore', coverId: coverRemoved ? undefined : draft.coverId }
  const hasCover = !!newCover || (!!draft.coverId && !coverRemoved)
  const positionText = locationLabel(draft.position, units, rooms)

  return (
    <div className="form-page">
      <header className="form-bar">
        <button type="button" className="form-bar__btn" onClick={cancel}>
          Annulla
        </button>
        <h1 className="form-bar__title">{editing ? 'Modifica libro' : 'Nuovo libro'}</h1>
        <button type="submit" form="book-form" className="form-bar__btn form-bar__btn--strong" disabled={saving || !loaded}>
          Salva
        </button>
      </header>

      <form id="book-form" className="form" onSubmit={onSubmit} noValidate>
        <div className="form__stage">
          {/* La copertina si compone mentre scrivi; toccandola metti la foto vera. */}
          <button type="button" className="form__cover pressable" onClick={() => fileRef.current?.click()} aria-label={hasCover ? 'Cambia la foto della copertina' : 'Aggiungi la foto della copertina'}>
            <BookCover book={coverPreview} src={newCoverUrl} size="l" colorFrom={coverTitle || 'Titolo'} />
            <span className="form__cover-photo">
              <Icon name="camera" size={18} />
              {coverBusy ? 'Un attimo…' : hasCover ? 'Cambia foto' : 'Metti la foto'}
            </span>
          </button>
          {hasCover && (
            <button
              type="button"
              className="link-btn form__remove-cover"
              onClick={() => {
                setNewCover(null)
                setCoverRemoved(true)
              }}
            >
              Togli la foto
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => onPickCover(e.target.files?.[0])} />
        </div>
        <label className="field">
          Titolo *
          <input id="f-title" className="input" value={draft.title} onChange={(e) => set('title', e.target.value)} aria-invalid={!!errors.title} autoComplete="off" enterKeyHint="next" />
          {errors.title && <span className="field__error">{errors.title}</span>}
        </label>
        <label className="field">
          Autore *
          <input id="f-author" className="input" value={draft.author} onChange={(e) => set('author', e.target.value)} aria-invalid={!!errors.author} autoComplete="off" enterKeyHint="next" />
          {errors.author && <span className="field__error">{errors.author}</span>}
        </label>

        <fieldset className="form__group">
          <legend className="field">Stato di lettura</legend>
          <div className="segmented">
            {(Object.keys(READING_LABELS) as ReadingStatus[]).map((s) => (
              <button key={s} type="button" aria-pressed={draft.readingStatus === s} onClick={() => set('readingStatus', draft.readingStatus === s ? undefined : s)}>
                {READING_LABELS[s]}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="field">
          Posizione nella libreria
          <button type="button" className="form__position pressable" onClick={() => setPickerOpen(true)}>
            <Icon name="pin" size={20} />
            <span>{positionText ?? 'Scegli dove si trova'}</span>
            <Icon name="chevron" size={16} />
          </button>
        </div>

        <label className="field">
          <span>
            ISBN <span className="field__hint">(sul retro, sopra il codice a barre)</span>
          </span>
          <input id="f-isbn" className="input" inputMode="numeric" value={draft.isbn} onChange={(e) => set('isbn', e.target.value)} placeholder="978…" autoComplete="off" />
          {warnings.isbn && <span className="field__warn">{warnings.isbn}</span>}
        </label>

        <label className="field">
          Casa editrice
          <input className="input" value={draft.publisher} onChange={(e) => set('publisher', e.target.value)} autoComplete="off" />
        </label>

        <div className="grid-2">
          <label className="field">
            Anno
            <input id="f-year" className="input" inputMode="numeric" value={draft.year} onChange={(e) => set('year', e.target.value.replace(/\D/g, '').slice(0, 4))} aria-invalid={!!errors.year} placeholder="AAAA" />
            {errors.year && <span className="field__error">{errors.year}</span>}
          </label>
          <label className="field">
            Pagine
            <input id="f-pages" className="input" inputMode="numeric" value={draft.pages} onChange={(e) => set('pages', e.target.value.replace(/\D/g, '').slice(0, 5))} aria-invalid={!!errors.pages} />
            {errors.pages && <span className="field__error">{errors.pages}</span>}
          </label>
        </div>

        <label className="field">
          Genere
          <input className="input" list="genres" value={draft.genre} onChange={(e) => set('genre', e.target.value)} placeholder="Scegli o scrivi" autoComplete="off" />
          <datalist id="genres">
            {genres.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </label>

        <fieldset className="form__group">
          <legend className="field">Fascia d’età consigliata</legend>
          <div className="chips">
            {AGE_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                className="chip pressable"
                aria-pressed={!customAge && ageSelected === p}
                onClick={() => {
                  setCustomAge(false)
                  const on = ageSelected === p
                  set('ageMin', on ? '' : String(p.min ?? ''))
                  set('ageMax', on ? '' : String(p.max ?? ''))
                }}
              >
                {p.label}
              </button>
            ))}
            <button type="button" className="chip chip--dashed pressable" aria-pressed={customAge} onClick={() => setCustomAge(!customAge)}>
              Altro
            </button>
          </div>
          {customAge && (
            <div className="grid-2 form__ages">
              <label className="field">
                Da anni
                <input id="f-age" className="input" inputMode="numeric" value={draft.ageMin} onChange={(e) => set('ageMin', e.target.value.replace(/\D/g, '').slice(0, 2))} aria-invalid={!!errors.age} />
              </label>
              <label className="field">
                A anni <span className="field__hint">(vuoto = senza limite)</span>
                <input className="input" inputMode="numeric" value={draft.ageMax} onChange={(e) => set('ageMax', e.target.value.replace(/\D/g, '').slice(0, 2))} aria-invalid={!!errors.age} />
              </label>
            </div>
          )}
          {errors.age && <span className="field__error">{errors.age}</span>}
        </fieldset>

        <label className="field">
          Note personali
          <textarea className="input" value={draft.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Regalo di…, prestato a…, da rileggere" />
        </label>

        <button type="submit" className="btn btn--primary btn--block pressable" disabled={saving || !loaded}>
          {editing ? 'Salva le modifiche' : 'Aggiungi alla libreria'}
        </button>
      </form>

      {placed && (
        <PlacedScene
          title={draft.title.trim()}
          where={locationLabel(draft.position, units, rooms, { withSlot: false })}
          neighbours={(books ?? []).filter((b) => b.id !== placed && !!draft.position.unitId && b.unitId === draft.position.unitId && b.cell === draft.position.cell)}
          onDone={() => navigate(`/libro/${placed}`, { replace: true })}
        />
      )}

      <PositionPicker
        open={pickerOpen}
        value={draft.position}
        onClose={() => setPickerOpen(false)}
        onConfirm={(p) => {
          set('position', p)
          setPickerOpen(false)
        }}
      />

      <Sheet open={dupes.length > 0} onClose={() => setDupes([])} title="È già in libreria?">
        <p className="confirm__message">
          {dupes.length === 1 ? 'C’è già un libro molto simile:' : `Ci sono già ${dupes.length} libri molto simili:`}
        </p>
        <ul className="dupes">
          {dupes.map((b) => (
            <li key={b.id} className="dupes__item">
              <BookCover book={b} size="s" />
              <span className="dupes__text">
                <b>{b.title}</b>
                <span>
                  {b.author}
                  {b.copies > 1 && ` · ${b.copies} copie`}
                </span>
                <span className="dupes__where">{locationLabel(b, units, rooms) ?? 'Senza posizione'}</span>
              </span>
              {!editing && (
                <button
                  type="button"
                  className="btn btn--primary btn--small pressable"
                  onClick={async () => {
                    await addCopy(b.id)
                    setDupes([])
                    toast(`Aggiunta una copia di «${b.title}»`)
                    navigate(`/libro/${b.id}`, { replace: true })
                  }}
                >
                  +1 copia
                </button>
              )}
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="btn btn--soft btn--block pressable"
          onClick={async () => {
            setDupes([])
            await persist()
          }}
        >
          {editing ? 'Salva comunque' : 'Salvalo come libro a parte'}
        </button>
      </Sheet>
    </div>
  )
}
