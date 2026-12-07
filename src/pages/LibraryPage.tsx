import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { ButtonLink, EmptyState } from '../components/ui'
import { BookCover } from '../components/BookCover'
import { BookRow } from '../components/BookRow'
import { Icon } from '../components/Icon'
import { SectionHeader } from '../components/SectionHeader'
import { ShelfView, UNPLACED } from '../components/ShelfView'
import { ConfirmSheet, Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { useBooks, useRooms, useUnits } from '../db/hooks'
import { locationLabel } from '../db/books'
import { removeSamples } from '../db/sample'
import { getJsonPref, getPref, setJsonPref, setPref } from '../lib/prefs'
import { SORTS, SORT_LABELS, sortBooks, type SortKey } from '../lib/sort'
import { pluralBooks } from '../lib/text'
import { withViewTransition } from '../lib/viewTransition'
import './pages.css'
import './search.css'
import './sections.css'

const VIEWS = ['scaffali', 'griglia', 'elenco'] as const
type View = (typeof VIEWS)[number]
const VIEW_LABELS: Record<View, string> = { scaffali: 'Scaffali', griglia: 'Griglia', elenco: 'Elenco' }

export function LibraryPage() {
  const books = useBooks()
  const units = useUnits()
  const rooms = useRooms()
  const toast = useToast()
  // La libreria ricorda l'ultima vista e l'ultimo ordine usati.
  const [view, setViewState] = useState<View>(() => getPref('lib.view', VIEWS, 'scaffali'))
  const [sort, setSortState] = useState<SortKey>(() => getPref('lib.sort', SORTS, 'recenti'))
  const [roomId, setRoomIdState] = useState<string>(() => getJsonPref('lib.room', ''))
  const { state } = useLocation()
  const [sortOpen, setSortOpen] = useState(false)
  const [confirmSamples, setConfirmSamples] = useState(false)
  // «Mostrami dov'è» (IMPR-006): /libreria?trova=<id> apre gli scaffali e illumina il dorso.
  const [params, setParams] = useSearchParams()
  const findId = params.get('trova') ?? undefined
  const found = findId ? books?.find((b) => b.id === findId) : undefined
  const shownView: View = found ? 'scaffali' : view

  useEffect(() => {
    if (!found) return
    const t = setTimeout(() => {
      document.getElementById(`spine-${found.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 450)
    return () => clearTimeout(t)
  }, [found])

  const closeFound = () => setParams({}, { replace: true, state })
  const setView = (v: View) => {
    if (findId) closeFound()
    setPref('lib.view', v)
    window.scrollTo?.(0, 0)
    withViewTransition(() => setViewState(v))
  }
  const setRoom = (id: string) => {
    if (findId) closeFound()
    setJsonPref('lib.room', id)
    setRoomIdState(id)
  }
  const setSort = (s: SortKey) => {
    setPref('lib.sort', s)
    setSortOpen(false)
    withViewTransition(() => setSortState(s))
  }

  const sorted = useMemo(() => sortBooks(books ?? [], sort, units, rooms), [books, sort, units, rooms])
  const samples = books?.filter((b) => b.sample).length ?? 0

  if (!books || !units || !rooms)
    return (
      <div className="section">
        <SectionHeader id="libreria" title="Libreria" />
      </div>
    )

  // Stanza mostrata: quella del libro cercato, l'ultima scelta, oppure la prima con dei libri.
  const roomOf = (b: (typeof books)[number]) => units.find((u) => u.id === b.unitId)?.roomId ?? UNPLACED
  const withBooks = new Set(books.map(roomOf))
  const choices = [...rooms.filter((r) => units.some((u) => u.roomId === r.id)).map((r) => ({ id: r.id, name: r.name })), ...(withBooks.has(UNPLACED) ? [{ id: UNPLACED, name: 'Senza posizione' }] : [])]
  const wanted = found ? roomOf(found) : roomId
  const current = choices.find((c) => c.id === wanted) ?? choices.find((c) => withBooks.has(c.id)) ?? choices[0]
  const room = current?.id === UNPLACED ? UNPLACED : rooms.find((r) => r.id === current?.id)
  const scene = books.length > 0 && shownView === 'scaffali'

  return (
    <div className={`section section--pill${scene ? ' room' : ''}`}>
      {scene && (
        <>
          <span className="room__glow" aria-hidden="true" />
          <svg className="room__lamp" width="70" height="160" viewBox="0 40 70 160" aria-hidden="true">
            <path d="M35 0v140" stroke="#6B4A2F" strokeWidth="3" />
            <path d="M12 172c0-18 9-32 23-32s23 14 23 32z" fill="#B5573A" />
            <circle cx="35" cy="175" r="8" fill="#FFE3A8" />
          </svg>
        </>
      )}
      <SectionHeader
        id="libreria"
        title="Libreria"
        aside={
          books.length > 0 && (
            <Link to="/seleziona" className="section-head__btn pressable" aria-label="Modifica più libri">
              <Icon name="pen" size={20} />
            </Link>
          )
        }
      />

      {books.length === 0 ? (
        <EmptyState title="Gli scaffali sono vuoti" text="Aggiungi il primo libro: bastano titolo e autore.">
          <ButtonLink to="/libro/nuovo" icon="plus">
            Aggiungi un libro
          </ButtonLink>
        </EmptyState>
      ) : (
        <>
          {scene ? (
            <div className="chip-row" role="group" aria-label="Stanza">
              {choices.map((c) => (
                <button key={c.id} type="button" className="chip pressable" aria-pressed={c.id === current?.id} onClick={() => setRoom(c.id)}>
                  {c.name}
                </button>
              ))}
            </div>
          ) : (
            <div className="list-head">
              <span>{pluralBooks(books.length)}</span>
              <button type="button" className="sort-btn pressable" onClick={() => setSortOpen(true)} aria-label={`Ordina: ${SORT_LABELS[sort]}`}>
                <Icon name="sort" size={16} />
                {SORT_LABELS[sort]}
              </button>
            </div>
          )}

          {samples > 0 && (
            <div className="notice notice--warm">
              <span>Stai vedendo {samples === 1 ? '1 libro di esempio' : `${samples} libri di esempio`}.</span>
              <button type="button" className="link-btn" onClick={() => setConfirmSamples(true)}>
                Toglili
              </button>
            </div>
          )}

          {found && (
            <div className="found-banner" role="status">
              <Icon name="pin" size={22} />
              <span>
                <b>{found.title}</b> è qui:
                <br />
                {locationLabel(found, units, rooms) ?? 'Senza posizione'}
              </span>
              <button type="button" aria-label="Chiudi" onClick={closeFound}>
                ×
              </button>
            </div>
          )}

          {scene && room && <ShelfView key={`${current?.id}-${found?.id ?? ''}`} books={books} units={units} room={room} highlightId={found?.id} />}
          {scene && <div className={`room__floor${room !== UNPLACED && units.some((u) => u.roomId === room?.id && u.kind !== 'mensola') ? ' room__floor--stand' : ''}`} aria-hidden="true" />}

          {shownView === 'griglia' && (
            <ul className="cover-grid">
              {sorted.map((b) => (
                <li key={b.id}>
                  <Link to={`/libro/${b.id}`} viewTransition className="cover-grid__item pressable">
                    <BookCover book={b} size="fluid" transitionName={`cover-${b.id}`} />
                    <span className="cover-grid__title">{b.title}</span>
                    <span className="cover-grid__where">{locationLabel(b, units, rooms, { withRoom: false, withSlot: false }) ?? b.author}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {shownView === 'elenco' && (
            <ul className="book-list">
              {sorted.map((b) => (
                <li key={b.id}>
                  <BookRow book={b} showWhere where={locationLabel(b, units, rooms, { withSlot: false })} />
                </li>
              ))}
            </ul>
          )}

          <div className="view-pill" role="group" aria-label="Vista">
            {VIEWS.map((v) => (
              <button key={v} type="button" aria-pressed={shownView === v} onClick={() => setView(v)}>
                {VIEW_LABELS[v]}
              </button>
            ))}
          </div>
        </>
      )}

      <Sheet open={sortOpen} onClose={() => setSortOpen(false)} title="Ordina per">
        <div className="sort-list" role="radiogroup" aria-label="Ordinamento">
          {SORTS.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={sort === s} className="sort-list__item pressable" onClick={() => setSort(s)}>
              <span>{SORT_LABELS[s]}</span>
              {sort === s && <Icon name="check" size={20} />}
            </button>
          ))}
        </div>
      </Sheet>

      <ConfirmSheet
        open={confirmSamples}
        title="Togliere i libri di esempio?"
        confirmLabel="Togli gli esempi"
        message="Verranno tolti solo i libri di esempio. I libri che hai aggiunto tu, le stanze e i mobili restano."
        onCancel={() => setConfirmSamples(false)}
        onConfirm={async () => {
          const n = await removeSamples()
          setConfirmSamples(false)
          toast(n === 1 ? 'Tolto 1 libro di esempio' : `Tolti ${n} libri di esempio`)
        }}
      />
    </div>
  )
}
