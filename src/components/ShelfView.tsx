import { Link } from 'react-router-dom'
import type { Book, Room, Unit } from '../db/types'
import { unitCells } from '../db/books'
import { coverColors } from './BookCover'
import { pluralBooks } from '../lib/text'
import './ShelfView.css'

type Props = { books: Book[]; units: Unit[]; rooms: Room[]; highlightId?: string }

const bySlotThenTitle = (a: Book, b: Book) => (a.slot ?? 999) - (b.slot ?? 999) || a.title.localeCompare(b.title, 'it')

/** Un dorso: altezza e spessore suggeriti dal numero di pagine, titolo scritto in verticale. */
function Spine({ book, index, delay, found }: { book: Book; index: number; delay: number; found?: boolean }) {
  const [bg, fg] = coverColors(book.title)
  const pages = book.pages ?? 160 + ((book.title.length * 37) % 260)
  const width = Math.round(Math.min(32, Math.max(16, 12 + pages / 28)))
  const height = 82 + ((book.title.length * 7 + index * 5) % 18)
  return (
    <Link
      to={`/libro/${book.id}`}
      viewTransition
      id={`spine-${book.id}`}
      className={`spine${found ? ' is-found' : ''}`}
      aria-label={`${book.title}, ${book.author}`}
      style={{ width, height, background: bg, color: fg, animationDelay: `${delay + index * 0.03}s`, viewTransitionName: `cover-${book.id}` }}
    >
      <span className="spine__title">{book.title}</span>
    </Link>
  )
}

function Doors({ cols }: { cols: number }) {
  return (
    <div className="doors" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {Array.from({ length: cols }, (_, i) => {
        const side = cols === 1 ? 'l' : i < cols / 2 ? 'l' : 'r'
        return (
          <span key={i} className={`door door--${side}`}>
            <span className="door__knob" />
          </span>
        )
      })}
    </div>
  )
}

/**
 * Vista «Scaffali»: i mobili veri dell'utente, stanza per stanza,
 * con i libri come dorsi dentro i vani. Le ante si aprono entrando (IMPR-002).
 */
export function ShelfView({ books, units, rooms, highlightId }: Props) {
  const byUnit = new Map<string, Book[]>()
  const unplaced: Book[] = []
  const unitIds = new Set(units.map((u) => u.id))
  for (const b of books) {
    if (b.unitId && unitIds.has(b.unitId)) {
      const list = byUnit.get(b.unitId) ?? []
      list.push(b)
      byUnit.set(b.unitId, list)
    } else unplaced.push(b)
  }

  if (units.length === 0) {
    return (
      <p className="shelfview__empty">
        Non hai ancora descritto i tuoi mobili. Vai in <Link to="/struttura">Struttura della libreria</Link> per creare stanze, librerie e mensole.
      </p>
    )
  }

  return (
    <div className={`shelfview${highlightId ? ' is-dimmed' : ''}`}>
      {rooms.map((room) => {
        const roomUnits = units.filter((u) => u.roomId === room.id)
        if (roomUnits.length === 0) return null
        return (
          <section key={room.id} className="shelfview__room" aria-label={room.name}>
            <p className="shelfview__room-name">{room.name}</p>
            {roomUnits.map((unit) => {
              const list = (byUnit.get(unit.id) ?? []).sort(bySlotThenTitle)
              const delay = unit.kind === 'ante' ? 0.85 : 0.1
              return (
                <div key={unit.id} className="shelfview__unit">
                  <div className="shelfview__unit-head">
                    <h2>{unit.name}</h2>
                    <span>{pluralBooks(list.length)}</span>
                  </div>
                  {unit.kind === 'mensola' ? (
                    <div className="wall-shelf">
                      <div className="wall-shelf__books">
                        {list.length === 0 && <span className="cell-empty">Vuota</span>}
                        {list.map((b, i) => (
                          <Spine key={b.id} book={b} index={i} delay={delay} found={b.id === highlightId} />
                        ))}
                      </div>
                      <div className="wall-shelf__plank" />
                    </div>
                  ) : (
                    <div className="case" style={{ gridTemplateColumns: `repeat(${unit.cols}, minmax(0, 1fr))` }}>
                      {unitCells(unit).map((cell) => {
                        const inCell = list.filter((b) => b.cell === cell)
                        return (
                          <div key={cell} className="case__cell">
                            <span className="case__label">{cell}</span>
                            {inCell.map((b, i) => (
                              <Spine key={b.id} book={b} index={i} delay={delay} found={b.id === highlightId} />
                            ))}
                          </div>
                        )
                      })}
                      {list.some((b) => !b.cell || !unitCells(unit).includes(b.cell)) && (
                        <div className="case__loose" style={{ gridColumn: `span ${unit.cols}` }}>
                          <span className="case__label">Senza vano</span>
                          {list
                            .filter((b) => !b.cell || !unitCells(unit).includes(b.cell))
                            .map((b, i) => (
                              <Spine key={b.id} book={b} index={i} delay={delay} found={b.id === highlightId} />
                            ))}
                        </div>
                      )}
                      {unit.kind === 'ante' && <Doors cols={unit.cols} />}
                    </div>
                  )}
                </div>
              )
            })}
          </section>
        )
      })}

      {unplaced.length > 0 && (
        <section className="shelfview__room" aria-label="Senza posizione">
          <div className="shelfview__unit-head">
            <h2>Senza posizione</h2>
            <span>{pluralBooks(unplaced.length)}</span>
          </div>
          <div className="wall-shelf wall-shelf--loose">
            <div className="wall-shelf__books">
              {unplaced.map((b, i) => (
                <Spine key={b.id} book={b} index={i} delay={0.1} found={b.id === highlightId} />
              ))}
            </div>
            <div className="wall-shelf__plank" />
          </div>
        </section>
      )}
    </div>
  )
}
