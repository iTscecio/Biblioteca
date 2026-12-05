import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import '@fontsource-variable/fraunces'
import '@fontsource-variable/inter'
import './styles/global.css'
import { App } from './App'
import { ToastProvider } from './components/Toast'
import { requestPersistentStorage } from './lib/storage'
import { ensureFirstRun } from './db/sample'
import { setupUpdates } from './components/UpdatePrompt'

// Chiede a Safari di non cancellare i dati dell'app quando lo spazio scarseggia.
void requestPersistentStorage()
// Al primo avvio: struttura di partenza e libri di esempio (rimovibili).
void ensureFirstRun().catch(() => {})
// Service worker: offline e avviso quando esce una nuova versione.
setupUpdates()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* HashRouter: funziona su GitHub Pages senza configurazioni del server */}
    <HashRouter>
      <ToastProvider>
        <App />
      </ToastProvider>
    </HashRouter>
  </StrictMode>,
)
