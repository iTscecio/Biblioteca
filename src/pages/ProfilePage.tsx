import { useEffect, useState } from 'react'
import { ComingSoon, PageHeader } from '../components/ui'
import { Icon } from '../components/Icon'
import { getStorageState, isInstalled, requestPersistentStorage, type StorageState } from '../lib/storage'
import { APP_NAME, APP_VERSION } from '../lib/version'
import './pages.css'

const STORAGE_TEXT: Record<StorageState, string> = {
  persistente: 'Protetti: Safari non li cancella',
  normale: 'Salvati su questo dispositivo',
  'non-supportato': 'Salvati su questo dispositivo',
}

export function ProfilePage() {
  const [storage, setStorage] = useState<StorageState | null>(null)
  const installed = isInstalled()

  useEffect(() => {
    let alive = true
    void getStorageState().then((s) => alive && setStorage(s))
    return () => {
      alive = false
    }
  }, [])

  async function protect() {
    setStorage(await requestPersistentStorage())
  }

  return (
    <>
      <PageHeader title="Profilo" subtitle="Impostazioni e gestione dell'app" />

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
        <details className="card install" open>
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

      <section className="settings">
        <h2 className="settings__title">La mia libreria</h2>
        <ComingSoon icon="shelves" title="Struttura della libreria" text="Stanze, mobili, vani e mensole" version="0.2.0" />
      </section>

      <p className="about">
        {APP_NAME} · versione {APP_VERSION}
      </p>
    </>
  )
}
