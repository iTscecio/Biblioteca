import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { SectionHeader } from '../components/SectionHeader'
import { Icon } from '../components/Icon'
import { ConfirmSheet, Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { useBooks, useUnits } from '../db/hooks'
import { removeSamples } from '../db/sample'
import { getStorageState, isInstalled, requestPersistentStorage, type StorageState } from '../lib/storage'
import { lastBackupLabel } from '../db/backup'
import { duplicateGroups } from '../db/duplicates'
import { APP_NAME, APP_VERSION } from '../lib/version'
import './pages.css'
import './sections.css'

const STORAGE_TEXT: Record<StorageState, string> = {
  persistente: 'Protetti: Safari non li cancella',
  normale: 'Salvati su questo dispositivo',
  'non-supportato': 'Salvati su questo dispositivo',
}

export function ProfilePage() {
  const [storage, setStorage] = useState<StorageState | null>(null)
  const [installed] = useState(isInstalled)
  const location = useLocation()
  const [open, setOpen] = useState<'aspetto' | 'telefono' | null>(() => ((location.state as { open?: string } | null)?.open === 'telefono' ? 'telefono' : null))
  const [confirmSamples, setConfirmSamples] = useState(false)
  const books = useBooks()
  const units = useUnits()
  const toast = useToast()
  const doubles = useMemo(() => books && duplicateGroups(books).length, [books])
  const samples = books?.filter((b) => b.sample).length ?? 0

  useEffect(() => {
    let alive = true
    void getStorageState().then((s) => alive && setStorage(s))
    return () => {
      alive = false
    }
  }, [])

  async function protect() {
    const s = await requestPersistentStorage()
    setStorage(s)
    toast(s === 'persistente' ? 'Dati protetti' : 'Safari non ha concesso la protezione: riprova dall’app installata')
  }

  const total = books?.length ?? 0
  const read = books?.filter((b) => b.readingStatus === 'letto').length ?? 0
  const bars = total ? Math.round((read / total) * 15) : 0
  const nums = [
    [books?.length, total === 1 ? 'libro' : 'libri'],
    [books && read, read === 1 ? 'letto' : 'letti'],
    [units?.length, units?.length === 1 ? 'mobile' : 'mobili'],
  ] as const

  return (
    <div className="section">
      <SectionHeader id="profilo" title="Profilo" />

      <section className="library-card" aria-label="Tessera della biblioteca">
        <h2>Tessera della biblioteca</h2>
        <div className="library-card__nums">
          {nums.map(([n, label], i) => (
            <span key={i}>
              <b>{n ?? '…'}</b>
              {label}
            </span>
          ))}
        </div>
        <span className="library-card__shelf" aria-hidden="true">
          {Array.from({ length: 15 }, (_, i) => (
            <i key={i} className={i < bars || (i === 0 && read > 0) ? 'is-read' : ''} style={{ height: 20 + ((i * 7) % 4) * 4 }} />
          ))}
        </span>
        <p>{total ? (read ? `Ne hai letti ${read} su ${total}` : 'Segna «Letto» nella scheda di un libro') : 'Aspetta il primo libro'}</p>
      </section>

      <div className="drawers">
        <div className="drawers__top" />
        <div className="drawers__body">
          <Link to="/statistiche" className="drawer">
            <span className="drawer__label">
              <b>Statistiche</b>Letti e generi
            </span>
          </Link>
          <Link to="/doppioni" className="drawer">
            <span className="drawer__label">
              <b>Doppioni</b>
              {doubles == null ? '…' : doubles ? `${doubles} da controllare` : 'Tutto a posto'}
            </span>
          </Link>
          <Link to="/struttura" className="drawer">
            <span className="drawer__label">
              <b>Struttura</b>Stanze e mobili
            </span>
          </Link>
          <Link to="/backup" className="drawer">
            <span className="drawer__label">
              <b>Backup</b>Ultimo: {lastBackupLabel().toLowerCase()}
            </span>
          </Link>
          <button type="button" className="drawer" onClick={() => setOpen('aspetto')}>
            <span className="drawer__label">
              <b>Aspetto</b>Come l’iPhone
            </span>
          </button>
          <button type="button" className="drawer" onClick={() => setOpen('telefono')}>
            <span className="drawer__label">
              <b>Telefono</b>App e memoria
            </span>
          </button>
        </div>
        <div className="case-feet" aria-hidden="true">
          <span />
          <span />
        </div>
      </div>

      {samples > 0 && (
        <div className="card settings__list">
          <button type="button" className="settings__row settings__row--action" onClick={() => setConfirmSamples(true)}>
            <span>Togli i libri di esempio</span>
            <span className="status">{samples}</span>
          </button>
        </div>
      )}

      <p className="about">
        {APP_NAME} · versione {APP_VERSION}
      </p>

      <Sheet open={open === 'aspetto'} onClose={() => setOpen(null)} title="Aspetto">
        <p className="confirm__message">Biblioteca segue il tuo iPhone: chiara di giorno, scura quando lo è lui.</p>
        <p className="confirm__message">
          Per cambiarlo apri <b>Impostazioni</b> dell’iPhone, poi <b>Schermo e luminosità</b>.
        </p>
      </Sheet>

      <Sheet open={open === 'telefono'} onClose={() => setOpen(null)} title="Telefono">
        <div className="card settings__list">
          <div className="settings__row">
            <span>App sulla schermata Home</span>
            <span className={installed ? 'status status--ok' : 'status'}>{installed ? 'Installata' : 'Non ancora'}</span>
          </div>
          <div className="settings__row">
            <span>Dati</span>
            <span className={storage === 'persistente' ? 'status status--ok' : 'status'}>{storage ? STORAGE_TEXT[storage] : '…'}</span>
          </div>
          {storage === 'normale' && (
            <button type="button" className="settings__row settings__row--action" onClick={protect}>
              <span>Proteggi i dati</span>
              <Icon name="shield" size={20} />
            </button>
          )}
        </div>
      {!installed && (
        <details className="card install">
          <summary>
            <span className="install__title">Come metterla sulla schermata Home</span>
            <Icon name="chevron" size={18} className="install__chev" />
          </summary>
          <ol className="install__steps">
            <li>
              Apri questa pagina con <b>Safari</b>.
            </li>
            <li>
              Tocca <b>Condividi</b> <Icon name="share" size={18} className="install__inline" /> in basso.
            </li>
            <li>
              Scegli <b>Aggiungi alla schermata Home</b>, poi <b>Aggiungi</b>.
            </li>
          </ol>
          <p className="install__note">Da lì si apre a tutto schermo, come un'app, e funziona anche senza connessione.</p>
        </details>
      )}
      </Sheet>

      <ConfirmSheet
        open={confirmSamples}
        title="Togliere i libri di esempio?"
        confirmLabel="Togli gli esempi"
        message="Verranno tolti solo i libri di esempio. I libri che hai aggiunto tu, le stanze e i mobili restano."
        onCancel={() => setConfirmSamples(false)}
        onConfirm={async () => {
          const n = await removeSamples()
          setConfirmSamples(false)
          toast(n === 1 ? 'Tolto 1 libro di esempio' : `Tolti ${n} libri di esempio`)
        }}
      />
    </div>
  )
}
