import { Link } from 'react-router-dom'
import { SectionHeader } from '../components/SectionHeader'
import './sections.css'

export function AddPage() {
  return (
    <div className="section section--fill">
      <SectionHeader id="aggiungi" title="Aggiungi un libro" />

      <Link to="/codici" className="scan-card pressable">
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

      <Link to="/libro/nuovo" className="paper-card">
        <span className="paper-card__title">Inserisci a mano</span>
        <span className="paper-card__row">Titolo</span>
        <span className="paper-card__row">Autore</span>
        <span className="paper-card__row">Dove si trova</span>
        <span className="paper-card__hole" aria-hidden="true" />
      </Link>
    </div>
  )
}
