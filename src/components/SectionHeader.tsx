import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { zoomOut, type SectionId } from '../lib/zoom'
import { Icon } from './Icon'

/** Come si è arrivati alla sezione: dalla schermata principale o da un'altra pagina. */
export type SectionState = { from?: 'home' | 'page' } | null

/** Titolo di una sezione con il tasto per tornare indietro. */
export function SectionHeader({ id, title, aside }: { id: SectionId; title: string; aside?: ReactNode }) {
  const navigate = useNavigate()
  const from = (useLocation().state as SectionState)?.from
  const back = () => {
    if (from === 'page') navigate(-1)
    else zoomOut(id, () => (from === 'home' ? navigate(-1) : navigate('/')))
  }
  return (
    <header className="section-head">
      <button type="button" className="section-head__btn pressable" aria-label={from === 'page' ? 'Indietro' : 'Torna alla schermata principale'} onClick={back}>
        <Icon name="back" size={22} />
      </button>
      <h1>{title}</h1>
      {aside && <div className="section-head__aside">{aside}</div>}
    </header>
  )
}
