import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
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
import { READING_LABELS, type Book, type ReadingStatus, type Room, type SavedFilter } from '../db/types'
import { addRecent, clearRecent, getRecent, removeRecent } from '../lib/recent'
import { AGE_FILTERS, countFilters, describeFilters, FILTER_KEYS, filterLabel, hasActiveFilters, isChosen, searchBooks, toggleFilter, upgradeFilters, type FilterKey, type SearchFilters, type SearchResult } from '../lib/search'
import { pluralBooks } from '../lib/text'
import { FindByCodeSheet } from './FindByCodeSheet'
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
    if (v && typeof v.q === 'string' && typeof v.f === 'object') return { q: v.q, f: upgradeFilters(v.f) }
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
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [codeOpen, setCodeOpen] = useState(false)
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
  const closeFilters = useCallback(() => setFiltersOpen(false), [])
  const closeCode = useCallback(() => setCodeOpen(false), [])

  const outcome = useMemo(() => searchBooks(books ?? [], query, filters, units ?? [], rooms ?? []), [books, query, filters, units, rooms])
  const active = query.trim().length > 0 || hasActiveFilters(filters)

  // Una ricerca che trova qualcosa finisce tra le recenti dopo una breve pausa.
  useEffect(() => {
    const q = query.trim()
    if (q.length < 2 || outcome.results.length === 0) return
    const t = setTimeout(() => setRecent(addRecent(q)), 1400)
    return () => clearTimeout(t)
  }, [query, outcome.results.length])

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

  const chosen = countFilters(filters)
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
        <button type="button" className="search-box__code pressable" aria-label="Cerca con il codice a barre" onClick={() => setCodeOpen(true)}>
          <Icon name="barcode" size={24} />
        </button>
      </div>

      <div className={`filter-bar${chosen ? ' filter-bar--wrap' : ''}`}>
        <button type="button" className="chip filter-bar__open pressable" aria-pressed={chosen > 0} aria-haspopup="dialog" onClick={() => setFiltersOpen(true)}>
          <Icon name="filter" size={16} /> Filtri{chosen ? ` · ${chosen}` : ''}
        </button>
        {FILTER_KEYS.flatMap((k) =>
          ((filters[k] ?? []) as unknown[]).map((v) => {
            const label = filterLabel(k, v, rooms ?? [], READING_LABELS)
            return (
              <button key={`${k}${JSON.stringify(v)}`} type="button" className="chip pressable" aria-label={`Togli il filtro «${label}»`} onClick={() => setFilters(toggleFilter(filters, k, v))}>
                {label} <span aria-hidden="true">×</span>
              </button>
            )
          }),
        )}
        {!active &&
          saved?.map((f) => (
            <button key={f.id} type="button" className="chip pressable" onClick={() => setBoth(f.query, upgradeFilters(f.filters))}>
              <Icon name="bookmark" size={16} /> {f.name}
            </button>
          ))}
        {!active &&
          recent.map((r) => (
            <span key={r} className="recent-chip">
              <button type="button" className="recent-chip__main pressable" onClick={() => setQuery(r)}>
                <Icon name="clock" size={16} /> {r}
              </button>
              <button type="button" className="recent-chip__x" aria-label={`Togli «${r}» dalle recenti`} onClick={() => setRecent(removeRecent(r))}>
                ×
              </button>
            </span>
          ))}
        {!active && recent.length > 1 && (
          <button type="button" className="link-btn" onClick={() => (clearRecent(), setRecent([]))}>
            Cancella recenti
          </button>
        )}
      </div>

      <section className="results">
          <div className="results__head">
            <p className="results__count" role="status">{pluralBooks(outcome.results.length)}</p>
            {active && (
              <button type="button" className="link-btn link-btn--danger" onClick={() => setBoth('', {})}>
                Azzera
              </button>
            )}
          </div>
          {outcome.correctedTo && <p className="results__fix">Risultati anche per «{outcome.correctedTo}»</p>}
          <ul className="cover-grid">
            {outcome.results.map((r) => (
              <ResultCard key={r.book.id} r={r} where={locationLabel(r.book, units, rooms, { withRoom: false, withSlot: false })} onWhere={() => showWhere(r.book)} onOpen={() => setRecent(addRecent(query))} />
            ))}
          </ul>
          {outcome.results.length === 0 && <p className="search-hint">Nessun libro corrisponde. Prova a togliere un filtro o a scrivere meno parole.</p>}
        </section>

      <FiltersSheet
        open={filtersOpen}
        onClose={closeFilters}
        books={books}
        filters={filters}
        onChange={setFilters}
        rooms={rooms ?? []}
        resultCount={outcome.results.length}
        saved={saved ?? []}
        onDelete={setToDelete}
        onSave={() => {
          setFiltersOpen(false)
          setSaveOpen(true)
        }}
      />

      <FindByCodeSheet open={codeOpen} onClose={closeCode} onWhere={showWhere} />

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

const byCount = (values: (string | undefined)[]) => {
  const count = new Map<string, number>()
  values.forEach((v) => v && count.set(v, (count.get(v) ?? 0) + 1))
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'it')).map(([v]) => v)
}

/** Tutti i filtri in un foglio solo, con più scelte insieme (IMPR-032). */
function FiltersSheet({
  open,
  onClose,
  books,
  filters,
  onChange,
  rooms,
  resultCount,
  saved,
  onDelete,
  onSave,
}: {
  open: boolean
  onClose: () => void
  books: Book[]
  filters: SearchFilters
  onChange: (f: SearchFilters) => void
  rooms: Room[]
  resultCount: number
  saved: SavedFilter[]
  onDelete: (f: SavedFilter) => void
  onSave: () => void
}) {
  const genres = useMemo(() => byCount(books.map((b) => b.genre)), [books])
  const publishers = useMemo(() => byCount(books.map((b) => b.publisher)), [books])
  const group = (key: FilterKey, title: string, values: unknown[]) => (
    <div className="field" role="group" aria-label={title}>
      {title}
      <div className="chips">
        {values.map((v) => (
          <button key={JSON.stringify(v)} type="button" className="chip pressable" aria-pressed={isChosen(filters, key, v)} onClick={() => onChange(toggleFilter(filters, key, v))}>
            {key === 'age' ? AGE_FILTERS.find((a) => a.id === v)?.label : filterLabel(key, v, rooms, READING_LABELS)}
          </button>
        ))}
      </div>
    </div>
  )

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Filtri"
      footer={
        <>
          <button type="button" className="btn btn--primary btn--block pressable" onClick={onClose}>
            {resultCount === 0 ? 'Nessun libro così' : `Mostra ${pluralBooks(resultCount)}`}
          </button>
          {hasActiveFilters(filters) && (
            <div className="filters__foot">
              <button type="button" className="link-btn" onClick={onSave}>
                <Icon name="bookmark" size={18} /> Salva questi filtri
              </button>
              <button type="button" className="link-btn link-btn--danger" onClick={() => onChange({})}>
                Togli tutti
              </button>
            </div>
          )}
        </>
      }
    >
      <div className="filters">
        {genres.length > 0 && (
          <div className="field">
            Genere
            <div className="genre-shelf genre-shelf--sheet">
              <div className={`genre-shelf__books${filters.genre?.length ? ' has-choice' : ''}`} role="group" aria-label="Genere">
                {genres.map((g, i) => {
                  const [background, color] = GENRE_COLORS[i % GENRE_COLORS.length]
                  return (
                    <button key={g} type="button" aria-pressed={isChosen(filters, 'genre', g)} onClick={() => onChange(toggleFilter(filters, 'genre', g))} style={{ background, color, height: Math.min(150, Math.max(108, g.length * 8.5 + 26) + ((i * 7) % 4) * 4) }}>
                      <span>{g}</span>
                    </button>
                  )
                })}
              </div>
              <div className="genre-shelf__plank" />
            </div>
          </div>
        )}
        {group('age', 'Età', AGE_FILTERS.map((a) => a.id))}
        {group('status', 'Lettura', Object.keys(READING_LABELS) as ReadingStatus[])}
        {group('place', 'Dove si trova', [...rooms.map((r) => ({ roomId: r.id })), { unplaced: true }])}
        {publishers.length > 0 && (
          <details className="filters__more" open={!!filters.publisher?.length || undefined}>
            <summary>
              Casa editrice <Icon name="chevron" size={18} />
            </summary>
            {group('publisher', 'Scegli una o più case editrici', publishers)}
          </details>
        )}
        {saved.length > 0 && (
          <div className="field">
            Filtri salvati
            <ul className="saved-list">
              {saved.map((f) => (
                <li key={f.id} className="saved-item">
                  <span className="saved-item__text">
                    <b>{f.name}</b>
                    <span>{describeFilters(f.query, upgradeFilters(f.filters), rooms, READING_LABELS)}</span>
                  </span>
                  <button type="button" className="icon-btn" aria-label={`Elimina il filtro «${f.name}»`} onClick={() => onDelete(f)}>
                    <Icon name="trash" size={17} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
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
