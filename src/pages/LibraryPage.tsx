import { useMemo, useState } from 'react'
import { ButtonLink, EmptyState, PageHeader } from '../components/ui'
import { BookRow } from '../components/BookRow'
import { ConfirmSheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { useBooks, useRooms, useUnits } from '../db/hooks'
import { locationLabel } from '../db/books'
import { removeSamples } from '../db/sample'
import { pluralBooks } from '../lib/text'
import './pages.css'

type Filter = 'tutti' | 'senza-posizione'

export function LibraryPage() {
  const books = useBooks()
  const units = useUnits()
  const rooms = useRooms()
  const toast = useToast()
  const [filter, setFilter] = useState<Filter>('tutti')
  const [confirmSamples, setConfirmSamples] = useState(false)

  const samples = books?.filter((b) => b.sample).length ?? 0
  const unplaced = books?.filter((b) => !b.unitId || !units?.some((u) => u.id === b.unitId)).length ?? 0
  const shown = useMemo(() => {
    if (!books) return []
    if (filter === 'senza-posizione') return books.filter((b) => !b.unitId || !units?.some((u) => u.id === b.unitId))
    return books
  }, [books, filter, units])

  if (!books) return <PageHeader title="Libreria" />

  return (
    <>
      <PageHeader title="Libreria" subtitle={pluralBooks(books.length)} />

      {books.length === 0 ? (
        <EmptyState title="Gli scaffali sono vuoti" text="Aggiungi il primo libro: bastano titolo e autore.">
          <ButtonLink to="/libro/nuovo" icon="plus">
            Aggiungi un libro
          </ButtonLink>
        </EmptyState>
      ) : (
        <>
          {samples > 0 && (
            <div className="notice notice--warm">
              <span>
                Stai vedendo {samples === 1 ? '1 libro di esempio' : `${samples} libri di esempio`}.
              </span>
              <button type="button" className="link-btn" onClick={() => setConfirmSamples(true)}>
                Toglili
              </button>
            </div>
          )}

          {unplaced > 0 && (
            <div className="segmented" role="group" aria-label="Mostra">
              <button type="button" aria-pressed={filter === 'tutti'} onClick={() => setFilter('tutti')}>
                Tutti
              </button>
              <button type="button" aria-pressed={filter === 'senza-posizione'} onClick={() => setFilter('senza-posizione')}>
                Senza posizione ({unplaced})
              </button>
            </div>
          )}

          <ul className="book-list stagger">
            {shown.map((b) => (
              <li key={b.id}>
                <BookRow book={b} where={locationLabel(b, units, rooms, { withSlot: false })} />
              </li>
            ))}
          </ul>
          <p className="soon-note">Le viste a scaffali e a griglia di copertine arrivano con la versione 0.3.0.</p>
        </>
      )}

      <ConfirmSheet
        open={confirmSamples}
        title="Togliere i libri di esempio?"
        confirmLabel="Togli gli esempi"
        message="Verranno tolti solo i libri di esempio. I libri che hai aggiunto tu, le stanze e i mobili restano."
        onCancel={() => setConfirmSamples(false)}
        onConfirm={async () => {
          const n = await removeSamples()
          setConfirmSamples(false)
          setFilter('tutti')
          toast(n === 1 ? 'Tolto 1 libro di esempio' : `Tolti ${n} libri di esempio`)
        }}
      />
    </>
  )
}
