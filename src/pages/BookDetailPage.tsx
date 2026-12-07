import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { BookCover } from '../components/BookCover'
import { Icon } from '../components/Icon'
import { PositionPicker } from '../components/PositionPicker'
import { ConfirmSheet } from '../components/Sheet'
import { Stepper } from '../components/Stepper'
import { useToast } from '../components/Toast'
import { deleteBook, locationLabel, setCopies } from '../db/books'
import { db } from '../db/db'
import { useBook, useRooms, useUnits } from '../db/hooks'
import { READING_LABELS } from '../db/types'
import { formatIsbn } from '../lib/isbn'
import { ageLabel } from '../lib/text'
import { canComplete } from '../db/complete'
import { CompleteSheet } from './CompleteSheet'
import './detail.css'

export function BookDetailPage() {
  const { id } = useParams()
  const book = useBook(id)
  const units = useUnits()
  const rooms = useRooms()
  const navigate = useNavigate()
  const toast = useToast()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)

  const back = () => (window.history.length > 1 ? navigate(-1) : navigate('/libreria'))

  if (book === undefined) return <div className="detail" aria-busy="true" />
  if (book === null) {
    return (
      <div className="detail detail--missing page-enter">
        <p>Questo libro non è più nella libreria.</p>
        <Link to="/libreria" className="btn btn--primary">
          Vai alla libreria
        </Link>
      </div>
    )
  }

  const where = locationLabel(book, units, rooms)
  const age = ageLabel(book.ageMin, book.ageMax)
  const facts: [string, string | undefined][] = [
    ['Casa editrice', book.publisher],
    ['Anno', book.year?.toString()],
    ['Pagine', book.pages?.toString()],
    ['Fascia d’età', age],
    ['Codice del club', book.clubCode],
    ['ISBN', book.isbn ? formatIsbn(book.isbn) : undefined],
  ]
  const shownFacts = facts.filter(([, v]) => v)

  return (
    <div className="detail">
      <section className="detail__hero">
        <div className="detail__bar">
          <button type="button" className="round-btn pressable" aria-label="Indietro" onClick={back}>
            <Icon name="back" size={20} />
          </button>
          <Link to={`/libro/${book.id}/modifica`} className="pill-btn pressable">
            <Icon name="pen" size={16} /> Modifica
          </Link>
        </div>
        <div className="detail__head page-enter">
          <BookCover book={book} size="l" transitionName={`cover-${book.id}`} />
          <div className="detail__titles">
            <h1>{book.title}</h1>
            <p className="detail__author">{book.author}</p>
            <div className="detail__tags">
              {book.genre && <span className="tag tag--green">{book.genre}</span>}
              {book.readingStatus && <span className="tag">{READING_LABELS[book.readingStatus]}</span>}
              {book.sample && <span className="tag tag--warm">Esempio</span>}
            </div>
          </div>
        </div>
      </section>

      <div className="detail__body stagger">
        <button type="button" className="where pressable" onClick={() => setPickerOpen(true)}>
          <span className="where__icon">
            <Icon name="pin" size={20} />
          </span>
          <span className="where__text">
            <span className="where__label">Dove si trova</span>
            <span className="where__value">{where ?? 'Senza posizione: tocca per sceglierla'}</span>
          </span>
          <Icon name="chevron" size={16} />
        </button>
        {where && (
          <Link to={`/libreria?trova=${book.id}`} state={{ from: 'page' }} className="btn btn--soft btn--block pressable">
            <Icon name="pin" size={18} /> Mostrami dov'è
          </Link>
        )}

        {shownFacts.length > 0 && (
          <dl className="facts card">
            {shownFacts.map(([k, v]) => (
              <div key={k} className={k === 'ISBN' || k === 'Codice del club' ? 'facts__wide' : undefined}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        )}

        {canComplete(book) && (
          <button type="button" className="btn btn--soft btn--block pressable" onClick={() => setCompleting(true)}>
            <Icon name="barcode" size={18} /> Completa dal codice
          </button>
        )}

        {book.notes && (
          <div className="card notes">
            <p className="notes__label">Note personali</p>
            <p className="notes__text">{book.notes}</p>
          </div>
        )}

        <Stepper
          name="copie"
          label={
            <span className="copies-label">
              <Icon name="copies" size={18} /> Copie in casa
            </span>
          }
          value={book.copies}
          min={1}
          max={99}
          onChange={(v) => setCopies(book.id, v)}
        />

        <button type="button" className="btn btn--ghost-danger btn--block pressable" onClick={() => setConfirmDelete(true)}>
          <Icon name="trash" size={18} /> Rimuovi dalla libreria
        </button>
      </div>

      <PositionPicker
        open={pickerOpen}
        value={{ unitId: book.unitId, cell: book.cell, slot: book.slot }}
        onClose={() => setPickerOpen(false)}
        showStructureLink
        onConfirm={async (p) => {
          await db.books.update(book.id, { unitId: p.unitId, cell: p.unitId ? p.cell : undefined, slot: p.unitId ? p.slot : undefined, updatedAt: Date.now() })
          setPickerOpen(false)
          toast(p.unitId ? 'Posizione aggiornata' : 'Posizione tolta')
        }}
      />

      <CompleteSheet book={book} open={completing} onClose={() => setCompleting(false)} />

      <ConfirmSheet
        open={confirmDelete}
        title="Rimuovere questo libro?"
        destructive
        confirmLabel="Sì, rimuovi il libro"
        message={
          <>
            «{book.title}» di {book.author} verrà eliminato dalla tua libreria digitale
            {book.coverId ? ', insieme alla foto della copertina' : ''}
            {book.notes ? ' e alle note' : ''}. Non si può annullare.
          </>
        }
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await deleteBook(book.id)
          setConfirmDelete(false)
          toast('Libro rimosso dalla libreria')
          navigate('/libreria', { replace: true })
        }}
      />
    </div>
  )
}
