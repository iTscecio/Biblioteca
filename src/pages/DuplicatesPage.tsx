import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookCover } from '../components/BookCover'
import { Icon } from '../components/Icon'
import { ConfirmSheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { locationLabel } from '../db/books'
import { duplicateGroups, keepAsCopies, mergedBook, mergeDuplicates, type DuplicateGroup } from '../db/duplicates'
import { useBooks, useRooms, useUnits } from '../db/hooks'
import { READING_LABELS, type Book } from '../db/types'
import { formatIsbn } from '../lib/isbn'
import './codici.css'
import './profile-pages.css'

const list = new Intl.ListFormat('it', { type: 'conjunction' })
const TIMES = ['', '', 'due', 'tre', 'quattro']
const times = (n: number) => TIMES[n] ?? String(n)

/** Controllo doppioni (IMPR-023). */
export function DuplicatesPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const books = useBooks()
  const rooms = useRooms()
  const units = useUnits()
  const groups = useMemo(() => books && duplicateGroups(books), [books])
  const [chosen, setChosen] = useState<Record<string, string>>({})
  const [asking, setAsking] = useState<{ group: DuplicateGroup; keep: Book }>()
  const [open, setOpen] = useState(false)

  const where = (b: Book) => locationLabel(b, units, rooms, { withRoom: (rooms?.length ?? 0) > 1 }) ?? 'Senza posizione'

  async function copies(g: DuplicateGroup) {
    try {
      await keepAsCopies(g.books.map((b) => b.id))
      toast('Va bene, restano tutte')
    } catch (e) {
      console.error(e)
      toast('Non ci sono riuscito: riprova')
    }
  }

  async function merge() {
    if (!asking) return
    try {
      await mergeDuplicates(asking.keep.id, asking.group.books.map((b) => b.id))
      toast('Schede unite')
    } catch (e) {
      console.error(e)
      toast('Non ci sono riuscito: i libri sono rimasti com’erano')
    }
    setOpen(false)
  }

  const gained = asking ? mergedBook(asking.keep, asking.group.books.filter((b) => b.id !== asking.keep.id)).gained : []
  const two = asking?.group.books.length === 2

  return (
    <div className="page-enter">
      <header className="codici__top">
        <button type="button" className="codici__again" onClick={() => navigate('/profilo')}>
          <Icon name="back" size={22} />
          Profilo
        </button>
      </header>
      <div className="backup">
        <div className="backup__intro">
          <h1>Doppioni</h1>
          {groups && (
            <p>
              {groups.length === 0
                ? 'Nessun libro risulta inserito due volte.'
                : `${groups.length === 1 ? '1 libro risulta inserito' : `${groups.length} libri risultano inseriti`} più di una volta. Tocca la scheda da tenere.`}
            </p>
          )}
        </div>
        {groups?.map((g) => {
          const keep = g.books.find((b) => b.id === chosen[g.key]) ?? g.books[0]
          const others = g.books.filter((b) => b !== keep)
          const { gained: add } = mergedBook(keep, others)
          const isbns = new Set(g.books.map((b) => b.isbn)).size > 1
          return (
            <section key={g.key} className="card double" aria-label={keep.title}>
              <div>
                <h2>{keep.title}</h2>
                <p>
                  {keep.author} · {g.why}
                </p>
              </div>
              <div className="double__list" role="radiogroup" aria-label="Scheda da tenere">
                {g.books.map((b) => {
                  const meta = [
                    b.title !== keep.title && b.title,
                    b.readingStatus && READING_LABELS[b.readingStatus],
                    b.genre,
                    b.publisher,
                    b.year,
                    isbns && b.isbn && `ISBN ${formatIsbn(b.isbn)}`,
                    b.copies > 1 && `${b.copies} copie`,
                  ].filter(Boolean)
                  return (
                    <button key={b.id} type="button" role="radio" aria-checked={b === keep} className="double__book pressable" onClick={() => setChosen((c) => ({ ...c, [g.key]: b.id }))}>
                      <BookCover book={b} size="s" />
                      <span className="double__text">
                        <b>{where(b)}</b>
                        <span>{meta.join(' · ') || 'Solo titolo e autore'}</span>
                      </span>
                      <span className="double__dot" aria-hidden="true" />
                    </button>
                  )
                })}
              </div>
              <p className="double__note">{add.length ? `Unendo si aggiunge: ${list.format(add)}.` : 'Questa scheda ha già tutto.'}</p>
              <div className="double__actions">
                <button
                  type="button"
                  className="btn btn--primary btn--block pressable"
                  onClick={() => {
                    setAsking({ group: g, keep })
                    setOpen(true)
                  }}
                >
                  Unisci in uno
                </button>
                <button type="button" className="btn btn--secondary btn--block pressable" onClick={() => copies(g)}>
                  Sono {times(g.books.length)} copie vere
                </button>
              </div>
            </section>
          )
        })}
      </div>

      <ConfirmSheet
        open={open}
        title={asking ? `Unire le ${times(asking.group.books.length)} schede di «${asking.keep.title}»?` : ''}
        confirmLabel="Unisci in uno"
        message={
          asking && (
            <>
              Resta questa: {where(asking.keep)}.{gained.length > 0 && ` Si aggiunge: ${list.format(gained)}.`} {two ? 'L’altra scheda viene eliminata' : 'Le altre schede vengono eliminate'}: non si può annullare.
            </>
          )
        }
        onCancel={() => setOpen(false)}
        onConfirm={merge}
      />
    </div>
  )
}
