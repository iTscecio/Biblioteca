import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BookCover } from '../components/BookCover'
import { Icon } from '../components/Icon'
import { SectionHeader } from '../components/SectionHeader'
import { ConfirmSheet, Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { ButtonLink, EmptyState } from '../components/ui'
import { locationLabel } from '../db/books'
import { useBooks, useRooms, useSavedFilters, useUnits } from '../db/hooks'
import { deleteFilter, saveFilter } from '../db/savedFilters'
import { READING_LABELS, type Book, type ReadingStatus, type SavedFilter } from '../db/types'
import { addRecent, clearRecent, getRecent, removeRecent } from '../lib/recent'
import { AGE_FILTERS, describeFilters, hasActiveFilters, searchBooks, type SearchFilters, type SearchResult } from '../lib/search'
import { pluralBooks } from '../lib/text'
import './search.css'
import './sections.css'

/** Colori dei libri-genere: dorso e scritta. */
const GENRE_COLORS = [
  ['#8a2f3a', '#ffffff'],
  ['#e3b04b', '#2b2118'],
  ['#3f6c8c', '#ffffff'],
  ['#2f5d46', '#ffffff'],
  ['#6b4a2f', '#ffffff'],
  ['#e9dcc3', '#2b2118'],
  ['#a94e32', '#ffffff'],
  ['#4a3347', '#ffffff'],
]

// La ricerca resta com'era quando torni da una scheda (solo durante la sessione).
const SESSION_KEY = 'biblioteca.ricerca'
function loadSession(): { q: string; f: SearchFilters } {
  try {
    const v = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null')
    if (v && typeof v.q === 'string' && typeof v.f === 'object') return v
  } catch {
    // ignorato
  }
  return { q: '', f: {} }
}
function saveSession(q: string, f: SearchFilters) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ q, f }))
  } catch {
    // ignorato
  }
}

export function SearchPage() {
  const books = useBooks()
  const units = useUnits()
  const rooms = useRooms()
  const saved = useSavedFilters()
  const toast = useToast()
  const navigate = useNavigate()

  const [query, setQueryState] = useState(() => loadSession().q)
  const [filters, setFiltersState] = useState<SearchFilters>(() => loadSession().f)
  const [recent, setRecent] = useState<string[]>(getRecent)
  const [moreOpen, setMoreOpen] = useState(false)
  const [saveOpen, setSaveOpen] = useState(false)
  const [toDelete, setToDelete] = useState<SavedFilter | null>(null)

  const setQuery = (q: string) => {
    saveSession(q, filters)
    setQueryState(q)
  }
  const setFilters = (f: SearchFilters) => {
    saveSession(query, f)
    setFiltersState(f)
  }
  const setBoth = (q: string, f: SearchFilters) => {
    saveSession(q, f)
    setQueryState(q)
    setFiltersState(f)
  }
  const toggle = <K extends keyof SearchFilters>(key: K, value: SearchFilters[K]) => {
    const same = JSON.stringify(filters[key]) === JSON.stringify(value)
    setFilters({ ...filters, [key]: same ? undefined : value })
  }

  const outcome = useMemo(() => searchBooks(books ?? [], query, filters, units ?? [], rooms ?? []), [books, query, filters, units, rooms])
  const active = query.trim().length > 0 || hasActiveFilters(filters)

  // Una ricerca che trova qualcosa finisce tra le recenti dopo una breve pausa.
  useEffect(() => {
    const q = query.trim()
    if (q.length < 2 || outcome.results.length === 0) return
    const t = setTimeout(() => setRecent(addRecent(q)), 1400)
    return () => clearTimeout(t)
  }, [query, outcome.results.length])

  const genres = useMemo(() => {
    const count = new Map<string, number>()
    books?.forEach((b) => b.genre && count.set(b.genre, (count.get(b.genre) ?? 0) + 1))
    return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([g]) => g)
  }, [books])

  if (!books)
    return (
      <div className="section">
        <SectionHeader id="cerca" title="Cerca" />
      </div>
    )

  if (books.length === 0) {
    return (
      <div className="section">
        <SectionHeader id="cerca" title="Cerca" />
        <EmptyState title="Ritrova ogni libro in un attimo" text="Prima servono dei libri da cercare: aggiungi il primo.">
          <ButtonLink to="/libro/nuovo" icon="plus" variant="secondary">
            Aggiungi un libro
          </ButtonLink>
        </EmptyState>
      </div>
    )
  }

  const statusKeys = Object.keys(READING_LABELS) as ReadingStatus[]
  const moreCount = (filters.publisher ? 1 : 0) + (filters.place ? 1 : 0)
  const summary = describeFilters(query, filters, rooms ?? [], READING_LABELS)

  const showWhere = (b: Book) => {
    setRecent(addRecent(query))
    if (b.unitId && units?.some((u) => u.id === b.unitId)) navigate(`/libreria?trova=${b.id}`, { state: { from: 'page' } })
    else {
      toast('Questo libro non ha ancora una posizione: sceglila dalla scheda')
      navigate(`/libro/${b.id}`)
    }
  }

  return (
    <div className="section">
      <SectionHeader id="cerca" title="Cerca" />

      <div className="search-box">
        <Icon name="search" size={20} />
        <input
          type="search"
          inputMode="search"
          enterKeyHint="search"
          aria-label="Cerca nella libreria"
          placeholder="Titolo, autore, note…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget.blur(), setRecent(addRecent(query)))}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
        />
        {query && (
          <button type="button" className="search-box__clear" aria-label="Cancella il testo" onClick={() => setQuery('')}>
            ×
          </button>
        )}
      </div>

      {genres.length > 0 && (
        <div className="genre-shelf">
          <div className={`genre-shelf__books${filters.genre ? ' has-choice' : ''}`} role="group" aria-label="Genere">
            {genres.map((g, i) => {
              const [background, color] = GENRE_COLORS[i % GENRE_COLORS.length]
              return (
                <button key={g} type="button" aria-pressed={filters.genre === g} onClick={() => toggle('genre', g)} style={{ background, color, height: Math.min(178, Math.max(134, g.length * 9.5 + 34) + ((i * 7) % 4) * 6) }}>
                  <span>{g}</span>
                </button>
              )
            })}
          </div>
          <div className="genre-shelf__plank" />
        </div>
      )}

      <div className="filter-rows">
        <div className="chip-row" role="group" aria-label="Fascia d’età">
          {AGE_FILTERS.map((a) => (
            <button key={a.id} type="button" className="chip pressable" aria-pressed={filters.age === a.id} onClick={() => toggle('age', a.id)}>
              {a.label}
            </button>
          ))}
        </div>
        <div className="chip-row" role="group" aria-label="Stato di lettura">
          {statusKeys.map((s) => (
            <button key={s} type="button" className="chip pressable" aria-pressed={filters.status === s} onClick={() => toggle('status', s)}>
              {READING_LABELS[s]}
            </button>
          ))}
        </div>
      </div>

      <div className="search-tools">
        <button type="button" className="link-btn search-tools__more" onClick={() => setMoreOpen(true)}>
          <Icon name="filter" size={16} /> Altri filtri{moreCount ? ` (${moreCount})` : ' · editore, posizione'}
        </button>
        {active && (
          <button type="button" className="link-btn link-btn--danger" onClick={() => setBoth('', {})}>
            Azzera
          </button>
        )}
      </div>

      {!active && (recent.length > 0 || (saved && saved.length > 0)) && (
        <div className="search-idle stagger">
          {recent.length > 0 && (
            <section>
              <div className="search-idle__head">
                <h2>Ricerche recenti</h2>
                <button type="button" className="link-btn" onClick={() => (clearRecent(), setRecent([]))}>
                  Cancella
                </button>
              </div>
              <div className="chips">
                {recent.map((r) => (
                  <span key={r} className="recent-chip">
                    <button type="button" className="recent-chip__main pressable" onClick={() => setQuery(r)}>
                      <Icon name="clock" size={14} /> {r}
                    </button>
                    <button type="button" className="recent-chip__x" aria-label={`Togli «${r}» dalle recenti`} onClick={() => setRecent(removeRecent(r))}>
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </section>
          )}
          {saved && saved.length > 0 && (
            <section>
              <div className="search-idle__head">
                <h2>Filtri salvati</h2>
              </div>
              <ul className="saved-list">
                {saved.map((f) => (
                  <li key={f.id} className="saved-item">
                    <button
                      type="button"
                      className="saved-item__main pressable"
                      onClick={() => setBoth(f.query, f.filters)}
                    >
                      <span className="saved-item__icon">
                        <Icon name="bookmark" size={18} />
                      </span>
                      <span className="saved-item__text">
                        <b>{f.name}</b>
                        <span>{describeFilters(f.query, f.filters, rooms ?? [], READING_LABELS)}</span>
                      </span>
                    </button>
                    <button type="button" className="icon-btn" aria-label={`Elimina il filtro «${f.name}»`} onClick={() => setToDelete(f)}>
                      <Icon name="trash" size={17} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      <section className="results">
          <p className="results__count" role="status">{pluralBooks(outcome.results.length)}</p>
          {outcome.correctedTo && <p className="results__fix">Risultati anche per «{outcome.correctedTo}»</p>}
          <ul className="cover-grid">
            {outcome.results.map((r) => (
              <ResultCard key={r.book.id} r={r} where={locationLabel(r.book, units, rooms, { withRoom: false, withSlot: false })} onWhere={() => showWhere(r.book)} onOpen={() => setRecent(addRecent(query))} />
            ))}
          </ul>
          {outcome.results.length === 0 && <p className="search-hint">Nessun libro corrisponde. Prova a togliere un filtro o a scrivere meno parole.</p>}
          {hasActiveFilters(filters) && (
            <button type="button" className="save-filter pressable" onClick={() => setSaveOpen(true)}>
              <Icon name="bookmark" size={18} /> Salva questi filtri
            </button>
          )}
        </section>

      <MoreFilters
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        books={books}
        filters={filters}
        onChange={setFilters}
        rooms={rooms ?? []}
        resultCount={outcome.results.length}
      />

      <SaveFilterSheet
        open={saveOpen}
        summary={summary}
        onClose={() => setSaveOpen(false)}
        onSave={async (name) => {
          await saveFilter(name, query, filters)
          setSaveOpen(false)
          toast(`Filtro «${name}» salvato`)
        }}
      />

      <ConfirmSheet
        open={toDelete !== null}
        title="Eliminare questo filtro salvato?"
        destructive
        confirmLabel="Elimina il filtro"
        message={`«${toDelete?.name ?? ''}» verrà tolto dai filtri salvati. I libri non cambiano.`}
        onCancel={() => setToDelete(null)}
        onConfirm={async () => {
          if (toDelete) await deleteFilter(toDelete.id)
          setToDelete(null)
        }}
      />
    </div>
  )
}

function ResultCard({ r, where, onWhere, onOpen }: { r: SearchResult; where?: string; onWhere: () => void; onOpen: () => void }) {
  const b = r.book
  return (
    <li className="result">
      <Link to={`/libro/${b.id}`} className="cover-grid__item pressable" onClick={onOpen}>
        <BookCover book={b} size="fluid" />
        <span className="cover-grid__title">{b.title}</span>
        {r.note && (
          <span className="result__note">
            «{r.note[0]}
            <mark>{r.note[1]}</mark>
            {r.note[2]}»
          </span>
        )}
      </Link>
      {where ? (
        <button type="button" className="result__pin pressable" aria-label={`Mostrami dov'è «${b.title}»`} onClick={onWhere}>
          <Icon name="pin" size={16} />
          <span>{where}</span>
        </button>
      ) : (
        <span className="result__none">Senza posizione</span>
      )}
    </li>
  )
}

function MoreFilters({
  open,
  onClose,
  books,
  filters,
  onChange,
  rooms,
  resultCount,
}: {
  open: boolean
  onClose: () => void
  books: Book[]
  filters: SearchFilters
  onChange: (f: SearchFilters) => void
  rooms: { id: string; name: string }[]
  resultCount: number
}) {
  const publishers = useMemo(() => {
    const set = new Map<string, number>()
    books.forEach((b) => b.publisher && set.set(b.publisher, (set.get(b.publisher) ?? 0) + 1))
    return [...set.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'it')).map(([p]) => p)
  }, [books])
  const placeOn = (p: SearchFilters['place']) => JSON.stringify(filters.place) === JSON.stringify(p)
  const setPlace = (p: SearchFilters['place']) => onChange({ ...filters, place: placeOn(p) ? undefined : p })

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Altri filtri"
      footer={
        <button type="button" className="btn btn--primary btn--block pressable" onClick={onClose}>
          {resultCount === 1 ? 'Mostra 1 risultato' : `Mostra ${resultCount} risultati`}
        </button>
      }
    >
      <div className="field">
        Casa editrice
        {publishers.length === 0 ? (
          <span className="field__hint">Nessun libro ha ancora la casa editrice.</span>
        ) : (
          <div className="chips">
            {publishers.map((p) => (
              <button key={p} type="button" className="chip pressable" aria-pressed={filters.publisher === p} onClick={() => onChange({ ...filters, publisher: filters.publisher === p ? undefined : p })}>
                {p}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="field">
        Dove si trova
        <div className="chips">
          {rooms.map((r) => (
            <button key={r.id} type="button" className="chip pressable" aria-pressed={placeOn({ roomId: r.id })} onClick={() => setPlace({ roomId: r.id })}>
              {r.name}
            </button>
          ))}
          <button type="button" className="chip pressable" aria-pressed={placeOn({ unplaced: true })} onClick={() => setPlace({ unplaced: true })}>
            Senza posizione
          </button>
        </div>
      </div>
      <p className="field__hint">{pluralBooks(resultCount)} con i filtri scelti.</p>
    </Sheet>
  )
}

function SaveFilterSheet({ open, summary, onClose, onSave }: { open: boolean; summary: string; onClose: () => void; onSave: (name: string) => Promise<void> }) {
  const [name, setName] = useState('')
  useEffect(() => {
    if (open) setName('')
  }, [open])
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (name.trim()) await onSave(name.trim())
  }
  return (
    <Sheet open={open} onClose={onClose} title="Salva questi filtri">
      <form className="sheet-form" onSubmit={submit}>
        <p className="confirm__message">{summary}</p>
        <label className="field">
          Nome
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. Narrativa ragazzi 10–14" autoFocus enterKeyHint="done" />
        </label>
        <button type="submit" className="btn btn--primary btn--block pressable" disabled={!name.trim()}>
          Salva
        </button>
      </form>
    </Sheet>
  )
}
