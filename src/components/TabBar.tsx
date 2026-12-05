import { NavLink } from 'react-router-dom'
import { Icon, type IconName } from './Icon'
import './TabBar.css'

type Tab = { to: string; label: string; icon: IconName; primary?: boolean }

const TABS: Tab[] = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/libreria', label: 'Libreria', icon: 'library' },
  { to: '/aggiungi', label: 'Aggiungi', icon: 'plus', primary: true },
  { to: '/cerca', label: 'Cerca', icon: 'search' },
  { to: '/profilo', label: 'Profilo', icon: 'user' },
]

export function TabBar() {
  return (
    <nav className="tabbar" aria-label="Navigazione principale">
      {TABS.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.to === '/'}
          className={({ isActive }) =>
            ['tabbar__item', tab.primary && 'tabbar__item--primary', isActive && 'is-active'].filter(Boolean).join(' ')
          }
        >
          {tab.primary ? (
            <span className="tabbar__fab">
              <Icon name={tab.icon} size={28} strokeWidth={2.2} />
            </span>
          ) : (
            <Icon name={tab.icon} />
          )}
          <span className="tabbar__label">{tab.label}</span>
        </NavLink>
      ))}
    </nav>
  )
}
