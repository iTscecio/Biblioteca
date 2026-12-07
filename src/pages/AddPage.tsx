import { Link } from 'react-router-dom'
import { PageHeader, SpineRow } from '../components/ui'
import { Icon } from '../components/Icon'
import './pages.css'

export function AddPage() {
  return (
    <>
      <PageHeader title="Aggiungi libri" subtitle="Scegli il modo più comodo." />

      <Link to="/libro/nuovo" className="option option--main pressable">
        <span className="option__icon option__icon--warm">
          <Icon name="pen" size={22} />
        </span>
        <span className="option__body">
          <span className="option__title">Inserisci a mano</span>
          <span className="option__text">Bastano titolo e autore</span>
        </span>
        <Icon name="chevron" size={18} />
      </Link>

      <Link to="/foto" className="photo-card pressable" aria-labelledby="photo-title">
        <div className="photo-card__frame" aria-hidden="true">
          <SpineRow count={14} />
          <span className="corner corner--tl" />
          <span className="corner corner--tr" />
          <span className="corner corner--bl" />
          <span className="corner corner--br" />
        </div>
        <div className="photo-card__head">
          <h2 id="photo-title">Fotografa un vano</h2>
          <span className="badge badge--on-dark">Più libri insieme</span>
        </div>
        <p className="photo-card__text">
          L’app legge i dorsi e li cerca nel catalogo. Prima di salvarli li controlli tu, uno per uno.
        </p>
      </Link>

      <Link to="/codici" className="option option--link pressable">
        <span className="option__icon">
          <Icon name="barcode" size={22} />
        </span>
        <span className="option__body">
          <span className="option__title">Inquadra i codici</span>
          <span className="option__text">Il codice a barre sul retro, un libro dopo l’altro</span>
        </span>
        <Icon name="chevron" size={18} />
      </Link>
    </>
  )
}
