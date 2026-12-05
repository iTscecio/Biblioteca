import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ButtonLink, EmptyState, PageHeader, SpineRow } from '../components/ui'
import { BookCover } from '../components/BookCover'
import { Icon } from '../components/Icon'
import { useBooks, useUnits } from '../db/hooks'
import { isInstalled } from '../lib/storage'
import { greeting } from '../lib/greeting'
import { pluralBooks } from '../lib/text'
import './pages.css'

export function HomePage() {
  const books = useBooks()
  const units = useUnits()
  const [installed] = useState(isInstalled)
  const [hello] = useState(() => greeting(new Date().getHours()))
  const count = books?.length ?? 0
  const recent = books?.slice(0, 6) ?? []
  const shelves = units?.length ?? 0

  return (
    <>
      <PageHeader eyebrow={`${hello},`} title="La tua biblioteca" />

      <Link to="/libreria" className="hero pressable" aria-label={`Apri la libreria: ${pluralBooks(count)}`}>
        <div className="hero__top">
          <div>
            <p className="hero__label">Libri catalogati</p>
            <p key={count} className="hero__count pop">
              {books ? count : '…'}
            </p>
          </div>
          <p className="hero__note">{shelves > 0 ? `${shelves} ${shelves === 1 ? 'mobile' : 'mobili'}` : 'La libreria è pronta'}</p>
        </div>
        <div className="hero__shelf">
          <SpineRow faded={count === 0} />
        </div>
        <div className="hero__plank" />
      </Link>

      <div className="quick">
        <Link to="/libro/nuovo" className="quick__item quick__item--primary pressable">
          <Icon name="pen" size={26} />
          <span>Aggiungi un libro a mano</span>
        </Link>
        <div className="quick__item quick__item--soon" aria-disabled="true">
          <Icon name="camera" size={26} />
          <span>Fotografa una mensola</span>
          <span className="badge">In arrivo · 0.5.0</span>
        </div>
      </div>

      {books && count === 0 && (
        <EmptyState title="Iniziamo dal primo libro" text="Bastano titolo e autore. Il resto puoi aggiungerlo quando vuoi.">
          <ButtonLink to="/libro/nuovo" icon="plus">
            Aggiungi un libro
          </ButtonLink>
        </EmptyState>
      )}

      {recent.length > 0 && (
        <section className="recent">
          <div className="recent__head">
            <h2 className="section-title">Ultimi inseriti</h2>
            <Link to="/libreria" className="link-btn">
              Vedi tutti
            </Link>
          </div>
          <ul className="recent__list stagger">
            {recent.map((b) => (
              <li key={b.id}>
                <Link to={`/libro/${b.id}`} className="recent__item pressable">
                  <BookCover book={b} size="m" />
                  <span className="recent__title">{b.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!installed && (
        <Link to="/profilo" className="option pressable">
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
