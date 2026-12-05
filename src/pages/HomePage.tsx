import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ButtonLink, EmptyState, PageHeader, SpineRow } from '../components/ui'
import { Icon } from '../components/Icon'
import { isInstalled } from '../lib/storage'
import { greeting } from '../lib/greeting'
import './pages.css'

export function HomePage() {
  const bookCount = 0 // I libri arrivano con la versione 0.2.0
  const [installed] = useState(isInstalled)
  const [hello] = useState(() => greeting(new Date().getHours()))

  return (
    <>
      <PageHeader eyebrow={`${hello},`} title="La tua biblioteca" />

      <Link to="/libreria" className="hero" aria-label={`Apri la libreria: ${bookCount} libri catalogati`}>
        <div className="hero__top">
          <div>
            <p className="hero__label">Libri catalogati</p>
            <p className="hero__count">{bookCount}</p>
          </div>
          <p className="hero__note">La libreria è pronta</p>
        </div>
        <div className="hero__shelf">
          <SpineRow faded={bookCount === 0} />
        </div>
        <div className="hero__plank" />
      </Link>

      <EmptyState
        title="Iniziamo dal primo libro"
        text="Presto potrai aggiungerli a mano, con il codice a barre o fotografando un'intera mensola."
      >
        <ButtonLink to="/aggiungi" icon="plus">
          Aggiungi libri
        </ButtonLink>
      </EmptyState>

      {!installed && (
        <Link to="/profilo" className="option">
          <span className="option__icon">
            <Icon name="share" size={22} />
          </span>
          <span className="option__body">
            <span className="option__title">Mettila sulla schermata Home</span>
            <span className="option__text">Si apre come un'app e funziona anche offline</span>
          </span>
          <Icon name="chevron" size={18} />
        </Link>
      )}
    </>
  )
}
