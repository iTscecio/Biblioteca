import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ButtonLink, EmptyState, PageHeader } from '../components/ui'
import { BookCover } from '../components/BookCover'
import { Icon } from '../components/Icon'
import { ReadingCorner } from '../components/ReadingCorner'
import { useBooks } from '../db/hooks'
import { isInstalled } from '../lib/storage'
import { greeting } from '../lib/greeting'
import './pages.css'

export function HomePage() {
  const books = useBooks()
  const [installed] = useState(isInstalled)
  const [hello] = useState(() => greeting(new Date().getHours()))
  const recent = books?.slice(0, 8) ?? []

  return (
    <>
      <PageHeader eyebrow={`${hello},`} title="La tua biblioteca" />

      <ReadingCorner count={books?.length} />

      {books && books.length === 0 && (
        <EmptyState title="Iniziamo dal primo libro" text="Tocca Aggiungi, qui sotto, per inserire il primo libro: bastano titolo e autore.">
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
                <Link to={`/libro/${b.id}`} viewTransition className="recent__item pressable">
                  <BookCover book={b} size="m" transitionName={`cover-${b.id}`} />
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
