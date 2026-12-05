import { Link } from 'react-router-dom'
import { ComingSoon, PageHeader, SpineRow } from '../components/ui'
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

      <section className="photo-card" aria-labelledby="photo-title">
        <div className="photo-card__frame" aria-hidden="true">
          <SpineRow count={14} />
          <span className="corner corner--tl" />
          <span className="corner corner--tr" />
          <span className="corner corner--bl" />
          <span className="corner corner--br" />
        </div>
        <div className="photo-card__head">
          <h2 id="photo-title">Fotografa una mensola</h2>
          <span className="badge badge--on-dark">In arrivo · 0.5.0</span>
        </div>
        <p className="photo-card__text">
          Riconosceremo più libri nella stessa foto. Prima di salvarli li controllerai tu, uno per uno.
        </p>
      </section>

      <ComingSoon icon="barcode" title="Dal codice ISBN" text="Inquadri il codice a barre sul retro" version="0.6.0" />
    </>
  )
}
