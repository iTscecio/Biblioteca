import { useState, type MouseEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { coverColors } from '../components/BookCover'
import { Icon } from '../components/Icon'
import { PageHeader } from '../components/ui'
import { UpdatePrompt } from '../components/UpdatePrompt'
import { useBooks, useUnits } from '../db/hooks'
import { isInstalled } from '../lib/storage'
import { backupReminder, snoozeBackup } from '../db/backup'
import { pluralBooks } from '../lib/text'
import { greeting } from '../lib/greeting'
import { zoomIn, type SectionId } from '../lib/zoom'
import './pages.css'
import './sections.css'

const HEIGHTS = [78, 92, 70, 84, 98, 74, 88, 64, 90, 80, 94, 72, 86, 76]

function Tile({ id, title, text, children }: { id: SectionId; title: string; text: string; children?: ReactNode }) {
  const navigate = useNavigate()
  const open = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    zoomIn(id, () => navigate(`/${id}`, { state: { from: 'home' } }))
  }
  return (
    <Link to={`/${id}`} data-tile={id} className={`tile tile--${id} pressable`} onClick={open}>
      {children}
      <span className="tile__title">{title}</span>
      <span className="tile__text">{text}</span>
    </Link>
  )
}

/** Schermata principale: quattro rettangoli, uno per sezione (IMPR-026). */
export function HomePage() {
  const books = useBooks()
  const units = useUnits()
  const [installed] = useState(isInstalled)
  const [hello] = useState(() => greeting(new Date().getHours()))
  const [snoozed, setSnoozed] = useState(false)
  const reminder = books && !snoozed ? backupReminder(books) : null
  const furniture = units?.length ? ` in ${units.length === 1 ? '1 mobile' : `${units.length} mobili`}` : ''
  const empty = books?.length === 0

  return (
    <div className="home">
      <PageHeader eyebrow={`${hello},`} title="La tua biblioteca" />
      <UpdatePrompt />
      {reminder && (
        <div className="backup-note" role="status">
          <b>{reminder.never ? 'Non hai ancora fatto un backup' : 'È un mese che non fai un backup'}</b>
          <span>{reminder.never || !reminder.added ? 'I tuoi libri stanno solo su questo telefono.' : `Da allora hai aggiunto ${pluralBooks(reminder.added)}.`}</span>
          <div>
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                snoozeBackup()
                setSnoozed(true)
              }}
            >
              Tra una settimana
            </button>
            <Link to="/backup" className="link-btn">
              Fai il backup
            </Link>
          </div>
        </div>
      )}

      <nav className="tiles" aria-label="Sezioni">
        <Tile id="libreria" title="Libreria" text={!books ? ' ' : empty ? 'Aspetta il primo libro' : pluralBooks(books.length) + furniture}>
          <span className="tile__shelf" aria-hidden="true">
            {books?.slice(0, 14).map((b, i) => (
              <span key={b.id} style={{ height: `${HEIGHTS[i]}%`, background: coverColors(b.title)[0] }} />
            ))}
          </span>
        </Tile>
        <Tile id="aggiungi" title="Aggiungi" text={empty ? 'Il primo libro' : 'Codice o a mano'}>
          <Icon name="plus" size={26} className="tile__icon" />
        </Tile>
        <Tile id="cerca" title="Cerca" text="Titolo, genere, età">
          <Icon name="search" size={26} className="tile__icon" />
        </Tile>
        <Tile id="profilo" title="Profilo" text="Backup e impostazioni">
          <Icon name="user" size={26} className="tile__icon" />
        </Tile>
      </nav>

      {!installed && (
        <Link to="/profilo" state={{ open: 'telefono' }} className="link-btn home__install">
          <Icon name="share" size={18} /> Mettila sulla schermata Home
        </Link>
      )}
    </div>
  )
}
