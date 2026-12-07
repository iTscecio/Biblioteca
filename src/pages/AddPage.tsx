import { Link } from 'react-router-dom'
import { PageHeader } from '../components/ui'
import { Icon } from '../components/Icon'
import './pages.css'

export function AddPage() {
  return (
    <>
      <PageHeader title="Aggiungi libri" subtitle="Scegli il modo più comodo." />

      <Link to="/codici" className="scan-card pressable">
        <span className="scan-card__art" aria-hidden="true">
          <span />
        </span>
        <span className="scan-card__title">Inquadra i codici</span>
        <span className="scan-card__text">Il codice a barre sul retro, un libro dopo l’altro. Vanno bene anche i libri dei club.</span>
      </Link>

      <Link to="/libro/nuovo" className="option option--link pressable">
        <span className="option__icon option__icon--warm">
          <Icon name="pen" size={22} />
        </span>
        <span className="option__body">
          <span className="option__title">Inserisci a mano</span>
          <span className="option__text">Bastano titolo e autore</span>
        </span>
        <Icon name="chevron" size={18} />
      </Link>
    </>
  )
}
