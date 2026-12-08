import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { useBooks, useRooms, useUnits } from '../db/hooks'
import { libraryStats, type Count } from '../lib/stats'
import { pluralBooks } from '../lib/text'
import './codici.css'
import './profile-pages.css'

const HEIGHTS = [78, 92, 70, 84, 96, 74, 88, 66]
const MAX_SPINES = 24
const TOP_GENRES = 8
const TOP_AUTHORS = 5

function Bars({ rows, max, wide }: { rows: (Count & { id?: string })[]; max: number; wide?: boolean }) {
  return (
    <ul className={`bars${wide ? ' bars--wide' : ''}`}>
      {rows.map((r) => (
        <li key={r.id ?? r.name}>
          <span className="bars__name">{r.name}</span>
          <span className="bars__track" aria-hidden="true">
            {r.n > 0 && <i style={{ width: `${(r.n / max) * 100}%` }} />}
          </span>
          <b>{r.n}</b>
        </li>
      ))}
    </ul>
  )
}

/** Statistiche della libreria (IMPR-022). */
export function StatsPage() {
  const navigate = useNavigate()
  const books = useBooks()
  const rooms = useRooms()
  const units = useUnits()
  const s = useMemo(() => books && rooms && units && libraryStats(books, units, rooms), [books, rooms, units])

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
          <h1>Statistiche</h1>
          {s?.total === 0 && <p>Aggiungi il primo libro e qui vedrai com’è fatta la tua libreria.</p>}
        </div>
        {s && s.total > 0 && <Stats s={s} />}
      </div>
    </div>
  )
}

function Stats({ s }: { s: ReturnType<typeof libraryStats> }) {
  const reading = [
    { id: 'letto', name: 'Letti', n: s.read },
    { id: 'in-lettura', name: 'In lettura', n: s.reading },
    { id: 'da-leggere', name: 'Da leggere', n: s.toRead },
    { id: 'nessuno', name: 'Non segnati', n: s.unset },
  ]
  // Pochi libri: un dorso per libro. Tanti: il ripiano è in proporzione.
  const count = Math.min(s.total, MAX_SPINES)
  const spines = Array.from({ length: count }, (_, i) => {
    const at = ((i + 0.5) / count) * s.total
    let sum = 0
    return reading.find((r) => (sum += r.n) > at)!.id
  })
  const genres = s.genres.slice(0, TOP_GENRES)
  const otherGenres = s.genres.slice(TOP_GENRES).reduce((t, g) => t + g.n, 0)
  const genreRows = [...genres, ...(otherGenres ? [{ id: '_altri', name: 'Altri generi', n: otherGenres }] : []), ...(s.noGenre ? [{ id: '_senza', name: 'Senza genere', n: s.noGenre }] : [])]
  const authors = s.authors.slice(0, TOP_AUTHORS)
  const maxAge = Math.max(1, ...s.ages.map((a) => a.n))
  const maxUnit = Math.max(1, s.unplaced, ...s.places.flatMap((r) => r.units.map((u) => u.n)))
  return (
    <>
      <section className="card stat">
        <h2>{s.read ? `Ne hai letti ${s.read} su ${s.total}` : `${pluralBooks(s.total)}, ancora nessuno segnato «Letto»`}</h2>
        <div className="stat__shelf" aria-hidden="true">
          {spines.map((id, i) => (
            <i key={i} className={`is-${id}`} style={{ height: HEIGHTS[i % HEIGHTS.length] }} />
          ))}
        </div>
        <ul className="stat__legend">
          {reading.map((r) => (
            <li key={r.id}>
              <i className={`is-${r.id}`} aria-hidden="true" />
              <span>{r.name}</span>
              <b>{r.n}</b>
            </li>
          ))}
        </ul>
      </section>
      <section className="card stat">
        <h2>Generi</h2>
        <Bars rows={genreRows} max={Math.max(...genreRows.map((g) => g.n))} />
      </section>
      <section className="card stat">
        <h2>Autori più presenti</h2>
        <Bars rows={authors} max={authors[0]?.n ?? 1} wide />
      </section>
      <section className="card stat">
        <h2>Per età</h2>
        <ul className="ages">
          {s.ages.map((a) => (
            <li key={a.name}>
              <span className="ages__name">{a.name}</span>
              <span className="ages__col">
                <b>{a.n}</b>
                <i className={a.n ? '' : 'is-zero'} style={{ height: a.n ? Math.max(6, (a.n / maxAge) * 88) : 3 }} aria-hidden="true" />
              </span>
            </li>
          ))}
        </ul>
        {s.noAge > 0 && <p className="stat__note">Senza età: {pluralBooks(s.noAge)}</p>}
      </section>
      <section className="card stat">
        <h2>Dove sono</h2>
        {s.places.map((r) => (
          <div key={r.id} className="stat__room">
            <p>
              <b>{r.name}</b>
              <b>{r.n}</b>
            </p>
            <Bars rows={r.units} max={maxUnit} wide />
          </div>
        ))}
        {s.unplaced > 0 && <Bars rows={[{ name: 'Senza posizione', n: s.unplaced }]} max={maxUnit} wide />}
      </section>
    </>
  )
}
