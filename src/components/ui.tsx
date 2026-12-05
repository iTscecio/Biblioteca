import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon, type IconName } from './Icon'
import './ui.css'

export function PageHeader({ eyebrow, title, subtitle, aside }: { eyebrow?: string; title: string; subtitle?: string; aside?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        {eyebrow && <p className="page-header__eyebrow">{eyebrow}</p>}
        <h1 className="page-header__title">{title}</h1>
        {subtitle && <p className="page-header__subtitle">{subtitle}</p>}
      </div>
      {aside}
    </header>
  )
}

/** Riga di dorsi decorativi, colori presi dalla palette. */
const SPINE_COLORS = ['var(--c-green)', 'var(--c-accent)', '#c9b48f', 'var(--c-wood-light)', '#3e4a5c', '#d8c7a6', '#8c3b2e', '#5e7a5a']
const HEIGHTS = [62, 54, 70, 48, 66, 58, 72, 50, 64, 56, 68, 46, 60, 70, 52, 66, 58, 62]
const WIDTHS = [14, 18, 12, 20, 16, 13, 22, 15, 17, 12, 19, 14, 21, 13, 16, 18, 15, 14]

export function SpineRow({ count = 18, faded = false }: { count?: number; faded?: boolean }) {
  return (
    <div className={`spine-row${faded ? ' spine-row--faded' : ''}`} aria-hidden="true">
      {HEIGHTS.slice(0, count).map((h, i) => (
        <span key={i} style={{ height: h, width: WIDTHS[i], background: SPINE_COLORS[i % SPINE_COLORS.length] }} />
      ))}
    </div>
  )
}

export function EmptyState({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <section className="empty">
      <div className="empty__shelf">
        <SpineRow count={9} faded />
        <div className="empty__plank" />
      </div>
      <h2 className="empty__title">{title}</h2>
      <p className="empty__text">{text}</p>
      {children}
    </section>
  )
}

export function ButtonLink({ to, icon, children, variant = 'primary' }: { to: string; icon?: IconName; children: ReactNode; variant?: 'primary' | 'secondary' }) {
  return (
    <Link to={to} className={`btn btn--${variant}`}>
      {icon && <Icon name={icon} size={20} />}
      {children}
    </Link>
  )
}

/** Opzione non ancora disponibile: visibile ma dichiarata «in arrivo», non toccabile. */
export function ComingSoon({ icon, title, text, version }: { icon: IconName; title: string; text: string; version: string }) {
  return (
    <div className="option option--soon" aria-disabled="true">
      <span className="option__icon">
        <Icon name={icon} size={22} />
      </span>
      <span className="option__body">
        <span className="option__title">{title}</span>
        <span className="option__text">{text}</span>
      </span>
      <span className="badge">In arrivo · {version}</span>
    </div>
  )
}
