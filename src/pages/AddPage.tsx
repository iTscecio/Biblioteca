import type { MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { SectionHeader } from '../components/SectionHeader'
import { zoomIn, type CardId } from '../lib/zoom'
import './sections.css'

export function AddPage() {
  const navigate = useNavigate()
  // La scheda toccata si allarga e diventa la pagina (IMPR-030).
  const open = (id: CardId, to: string) => (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    zoomIn(id, () => navigate(to, { state: { from: 'card' } }))
  }
  return (
    <div className="section section--fill">
      <SectionHeader id="aggiungi" title="Aggiungi un libro" />

      <Link to="/codici" data-tile="codici" onClick={open('codici', '/codici')} className="scan-card pressable">
        <span className="scan-card__art" aria-hidden="true">
          <span className="scan-card__book">
            <i />
            <i />
            <i />
            <i />
            <span className="scan-card__code">
              <span className="scan-card__bars" />
              <span className="scan-card__line" />
            </span>
          </span>
        </span>
        <span className="scan-card__title">Inquadra i codici</span>
        <span className="scan-card__text">Un libro dopo l’altro, dal codice sul retro. Vanno bene anche i libri dei club.</span>
      </Link>

      <Link to="/libro/nuovo" data-tile="mano" onClick={open('mano', '/libro/nuovo')} className="paper-card">
        <span className="paper-card__title">Inserisci a mano</span>
        <span className="paper-card__row">Titolo</span>
        <span className="paper-card__row">Autore</span>
        <span className="paper-card__row">Dove si trova</span>
        <span className="paper-card__hole" aria-hidden="true" />
      </Link>
    </div>
  )
}
