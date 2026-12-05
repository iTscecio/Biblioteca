import { ComingSoon, PageHeader, SpineRow } from '../components/ui'
import { Icon } from '../components/Icon'
import './pages.css'

export function AddPage() {
  return (
    <>
      <PageHeader title="Aggiungi libri" subtitle="Scegli il modo più comodo." />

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
        <p className="photo-card__hint">
          <Icon name="camera" size={18} /> Fotocamera o galleria dell'iPhone
        </p>
      </section>

      <ComingSoon icon="pen" title="Inserisci a mano" text="Bastano titolo e autore" version="0.2.0" />
      <ComingSoon icon="barcode" title="Dal codice ISBN" text="Inquadri il codice a barre sul retro" version="0.6.0" />
    </>
  )
}
