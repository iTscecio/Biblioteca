import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/ui'
import { Icon } from '../components/Icon'
import { ConfirmSheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { useBooks, useRooms, useUnits } from '../db/hooks'
import { removeSamples } from '../db/sample'
import { getStorageState, isInstalled, requestPersistentStorage, type StorageState } from '../lib/storage'
import { lastBackupLabel } from '../db/backup'
import { APP_NAME, APP_VERSION } from '../lib/version'
import './pages.css'

const STORAGE_TEXT: Record<StorageState, string> = {
  persistente: 'Protetti: Safari non li cancella',
  normale: 'Salvati su questo dispositivo',
  'non-supportato': 'Salvati su questo dispositivo',
}

export function ProfilePage() {
  const [storage, setStorage] = useState<StorageState | null>(null)
  const [installed] = useState(isInstalled)
  const [confirmSamples, setConfirmSamples] = useState(false)
  const books = useBooks()
  const rooms = useRooms()
  const units = useUnits()
  const toast = useToast()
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

  return (
    <>
      <PageHeader title="Profilo" subtitle="Impostazioni e gestione dell'app" />

      <div className="stats">
        <div className="card stats__item">
          <b>{books?.length ?? '…'}</b>
          <span>libri</span>
        </div>
        <div className="card stats__item">
          <b>{rooms?.length ?? '…'}</b>
          <span>{rooms?.length === 1 ? 'stanza' : 'stanze'}</span>
        </div>
        <div className="card stats__item">
          <b>{units?.length ?? '…'}</b>
          <span>{units?.length === 1 ? 'mobile' : 'mobili'}</span>
        </div>
      </div>

      <section className="settings">
        <h2 className="settings__title">La mia libreria</h2>
        <Link to="/struttura" className="option option--link pressable">
          <span className="option__icon">
            <Icon name="shelves" size={22} />
          </span>
          <span className="option__body">
            <span className="option__title">Struttura della libreria</span>
            <span className="option__text">Stanze, mobili, vani e mensole</span>
          </span>
          <Icon name="chevron" size={18} />
        </Link>
        <Link to="/backup" className="option option--link pressable">
          <span className="option__icon">
            <Icon name="shield" size={22} />
          </span>
          <span className="option__body">
            <span className="option__title">Backup</span>
            <span className="option__text">Ultimo: {lastBackupLabel().toLowerCase()}</span>
          </span>
          <Icon name="chevron" size={18} />
        </Link>
        {samples > 0 && (
          <div className="card settings__list">
            <button type="button" className="settings__row settings__row--action" onClick={() => setConfirmSamples(true)}>
              <span>Togli i libri di esempio</span>
              <span className="status">{samples}</span>
            </button>
          </div>
        )}
      </section>

      <section className="settings">
        <h2 className="settings__title">Questo iPhone</h2>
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
          <div className="settings__row">
            <span>Aspetto</span>
            <span className="status">Chiaro o scuro, come l'iPhone</span>
          </div>
        </div>
      </section>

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

      <p className="about">
        {APP_NAME} · versione {APP_VERSION}
      </p>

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
    </>
  )
}
