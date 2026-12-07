import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Book, Room, Unit } from '../db/types'
import { unitCells } from '../db/books'
import { coverColors } from './BookCover'
import { BookRow } from './BookRow'
import { Sheet } from './Sheet'
import { pluralBooks } from '../lib/text'
import './ShelfView.css'

/** Stanza finta che raccoglie i libri senza un posto. */
export const UNPLACED = 'senza-posizione'

type Props = { books: Book[]; units: Unit[]; room: Room | typeof UNPLACED; highlightId?: string }
type Open = { title: string; ids: string[] }

const bySlotThenTitle = (a: Book, b: Book) => (a.slot ?? 999) - (b.slot ?? 999) || a.title.localeCompare(b.title, 'it')

/** Un dorso: altezza e spessore suggeriti dal numero di pagine, titolo scritto in verticale. */
function Spine({ book, index, delay, found, lean }: { book: Book; index: number; delay: number; found?: boolean; lean?: boolean }) {
  const [bg, fg] = coverColors(book.title)
  const pages = book.pages ?? 160 + ((book.title.length * 37) % 260)
  const width = Math.round(Math.min(32, Math.max(16, 12 + pages / 28)))
  const height = 76 + ((book.title.length * 7 + index * 5) % 18)
  return (
    <span
      id={`spine-${book.id}`}
      className={`spine${found ? ' is-found' : ''}${lean ? ' is-leaning' : ''}`}
      style={{ flexBasis: width, height, background: bg, color: fg, animationDelay: `${delay + Math.min(index, 12) * 0.03}s`, viewTransitionName: `cover-${book.id}` }}
    >
      <span className="spine__title">{book.title}</span>
    </span>
  )
}

/** Una fila di dorsi: se sono tanti si stringono, e il libro cercato si vede sempre. */
function Spines({ list, max, delay, highlightId, lean }: { list: Book[]; max: number; delay: number; highlightId?: string; lean?: boolean }) {
  let shown = list.slice(0, max)
  const found = list.find((b) => b.id === highlightId)
  if (found && !shown.includes(found)) shown = [...shown.slice(0, -1), found]
  return (
    <>
      {shown.map((b, i) => (
        <Spine key={b.id} book={b} index={i} delay={delay} found={b.id === highlightId} lean={lean && list.length > 1 && list.length < 5 && i === list.length - 1} />
      ))}
    </>
  )
}

function Doors({ cols }: { cols: number }) {
  return (
    <span className="doors" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {Array.from({ length: cols }, (_, i) => (
        <span key={i} className={`door door--${cols === 1 || i < cols / 2 ? 'l' : 'r'}`}>
          <span className="door__knob" />
        </span>
      ))}
    </span>
  )
}

function Plant() {
  return (
    <svg className="plant" width="38" height="56" viewBox="0 0 38 56" aria-hidden="true">
      <path d="M19 38C8 34 5 22 8 12c8 4 12 14 11 26zM19 38c0-14 4-26 13-31 3 12-2 26-13 31zM19 38c-2-12-2-24 1-36 5 12 4 25-1 36z" fill="#5E7B5A" />
      <path d="M9 38h20l-3 18H12z" fill="#B5573A" />
    </svg>
  )
}

/**
 * Vista «Scaffali»: una stanza con i suoi mobili veri (IMPR-026).
 * Le mensole stanno sul muro, le librerie sotto; toccando un vano si vedono i suoi libri.
 * Le ante si aprono entrando (IMPR-002).
 */
export function ShelfView({ books, units, room, highlightId }: Props) {
  const [open, setOpen] = useState<Open | null>(null)
  const [last, setLast] = useState<Open | null>(null)
  const show = (title: string, list: Book[]) => {
    const o = { title, ids: list.map((b) => b.id) }
    setLast(o)
    setOpen(o)
  }
  const unitIds = new Set(units.map((u) => u.id))
  const unplaced = books.filter((b) => !b.unitId || !unitIds.has(b.unitId))
  const inRoom = room === UNPLACED ? [] : units.filter((u) => u.roomId === room.id)
  const shelves = inRoom.filter((u) => u.kind === 'mensola')
  const cases = inRoom.filter((u) => u.kind !== 'mensola')
  const inUnit = (u: Unit) => books.filter((b) => b.unitId === u.id).sort(bySlotThenTitle)
  const openBooks = (last?.ids ?? []).map((id) => books.find((b) => b.id === id)).filter((b): b is Book => !!b)
  const rows = Array.from({ length: Math.min(6, Math.ceil(unplaced.length / 12)) }, (_, i) => unplaced.slice(i * 12, i * 12 + 12))

  return (
    <section className={`shelfview${highlightId ? ' is-dimmed' : ''}`} aria-label={room === UNPLACED ? 'Senza posizione' : room.name}>
      {room === UNPLACED && (
        <div className="shelfview__unit">
          <div className="shelfview__unit-head">
            <h2>Da sistemare</h2>
            <span>{pluralBooks(unplaced.length)}</span>
          </div>
          <button type="button" className="wall-shelf" aria-label={`Senza posizione: ${pluralBooks(unplaced.length)}`} onClick={() => show('Senza posizione', unplaced)}>
            {rows.map((r, i) => (
              <span key={i} className="wall-shelf__level">
                <span className="wall-shelf__books">
                  <Spines list={r} max={12} delay={0.1} highlightId={highlightId} lean />
                </span>
                <span className="wall-shelf__plank" />
              </span>
            ))}
          </button>
        </div>
      )}

      {room !== UNPLACED && inRoom.length === 0 && (
        <p className="shelfview__empty">
          Qui non c’è ancora nessun mobile. Aggiungilo in <Link to="/struttura">Struttura della libreria</Link>.
        </p>
      )}

      {shelves.map((unit, i) => {
        const list = inUnit(unit)
        return (
          <div key={unit.id} className="shelfview__unit">
            <div className="shelfview__unit-head">
              <h2>{unit.name}</h2>
              <span>{list.length ? pluralBooks(list.length) : 'vuota'}</span>
            </div>
            <button type="button" className="wall-shelf" disabled={!list.length} aria-label={`${unit.name}: ${pluralBooks(list.length)}`} onClick={() => show(unit.name, list)}>
              <span className="wall-shelf__books">
                <Spines list={list} max={36} delay={0.1} highlightId={highlightId} lean />
                {i === 0 && list.length <= 8 && <Plant />}
              </span>
              <span className="wall-shelf__plank" />
            </button>
          </div>
        )
      })}

      {cases.map((unit) => {
        const list = inUnit(unit)
        const delay = unit.kind === 'ante' ? 0.85 : 0.1
        const cells = unitCells(unit)
        const loose = list.filter((b) => !b.cell || !cells.includes(b.cell))
        return (
          <div key={unit.id} className="shelfview__unit">
            <div className="shelfview__unit-head">
              <h2>{unit.name}</h2>
              <span>{list.length ? pluralBooks(list.length) : 'vuota'}</span>
            </div>
            <div className="case-top" />
            <div className="case" style={{ gridTemplateColumns: `repeat(${unit.cols}, minmax(0, 1fr))` }}>
              {cells.map((cell) => {
                const inCell = list.filter((b) => b.cell === cell)
                return (
                  <button
                    key={cell}
                    type="button"
                    className="case__cell"
                    disabled={!inCell.length}
                    aria-label={`Vano ${cell}: ${inCell.length ? pluralBooks(inCell.length) : 'vuoto'}`}
                    onClick={() => show(`Vano ${cell}`, inCell)}
                  >
                    <span className="case__label">{cell}</span>
                    <Spines list={inCell} max={Math.max(6, Math.floor(44 / unit.cols))} delay={delay} highlightId={highlightId} lean={unit.cols < 4} />
                  </button>
                )
              })}
              {loose.length > 0 && (
                <button type="button" className="case__cell" style={{ gridColumn: '1 / -1' }} aria-label={`Senza vano: ${pluralBooks(loose.length)}`} onClick={() => show('Senza vano', loose)}>
                  <span className="case__label">Senza vano</span>
                  <Spines list={loose} max={36} delay={delay} highlightId={highlightId} />
                </button>
              )}
              {unit.kind === 'ante' && <Doors cols={unit.cols} />}
            </div>
            <div className="case-feet" aria-hidden="true">
              <span />
              <span />
            </div>
          </div>
        )
      })}

      <Sheet open={open !== null} onClose={() => setOpen(null)} title={last?.title ?? ''}>
        <ul className="book-list">
          {openBooks.map((b) => (
            <li key={b.id}>
              <BookRow book={b} />
            </li>
          ))}
        </ul>
      </Sheet>
    </section>
  )
}
