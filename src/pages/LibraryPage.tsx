import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ButtonLink, EmptyState, PageHeader } from '../components/ui'
import { BookCover } from '../components/BookCover'
import { BookRow } from '../components/BookRow'
import { Icon } from '../components/Icon'
import { ShelfView } from '../components/ShelfView'
import { ConfirmSheet, Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { useBooks, useRooms, useUnits } from '../db/hooks'
import { locationLabel } from '../db/books'
import { removeSamples } from '../db/sample'
import { getPref, setPref } from '../lib/prefs'
import { SORTS, SORT_LABELS, sortBooks, type SortKey } from '../lib/sort'
import { pluralBooks } from '../lib/text'
import { withViewTransition } from '../lib/viewTransition'
import './pages.css'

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
  const [sortOpen, setSortOpen] = useState(false)
  const [confirmSamples, setConfirmSamples] = useState(false)

  const setView = (v: View) => {
    setPref('lib.view', v)
    withViewTransition(() => setViewState(v))
  }
  const setSort = (s: SortKey) => {
    setPref('lib.sort', s)
    setSortOpen(false)
    withViewTransition(() => setSortState(s))
  }

  const sorted = useMemo(() => sortBooks(books ?? [], sort, units, rooms), [books, sort, units, rooms])
  const samples = books?.filter((b) => b.sample).length ?? 0

  if (!books || !units || !rooms) return <PageHeader title="Libreria" />

  return (
    <>
      <PageHeader
        title="Libreria"
        subtitle={`${pluralBooks(books.length)}${units.length ? ` · ${units.length} ${units.length === 1 ? 'mobile' : 'mobili'}` : ''}`}
        aside={
          books.length > 0 && view !== 'scaffali' ? (
            <button type="button" className="sort-btn pressable" onClick={() => setSortOpen(true)} aria-label={`Ordina: ${SORT_LABELS[sort]}`}>
              <Icon name="sort" size={16} />
              {SORT_LABELS[sort]}
            </button>
          ) : undefined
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
          <div className="segmented" role="group" aria-label="Vista">
            {VIEWS.map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
                {VIEW_LABELS[v]}
              </button>
            ))}
          </div>

          {samples > 0 && (
            <div className="notice notice--warm">
              <span>Stai vedendo {samples === 1 ? '1 libro di esempio' : `${samples} libri di esempio`}.</span>
              <button type="button" className="link-btn" onClick={() => setConfirmSamples(true)}>
                Toglili
              </button>
            </div>
          )}

          {view === 'scaffali' && <ShelfView key="scaffali" books={books} units={units} rooms={rooms} />}

          {view === 'griglia' && (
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

          {view === 'elenco' && (
            <ul className="book-list">
              {sorted.map((b) => (
                <li key={b.id}>
                  <BookRow book={b} where={locationLabel(b, units, rooms, { withSlot: false })} />
                </li>
              ))}
            </ul>
          )}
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
    </>
  )
}
