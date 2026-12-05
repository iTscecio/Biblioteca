import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import '@fontsource-variable/fraunces'
import '@fontsource-variable/inter'
import './styles/global.css'
import { App } from './App'
import { requestPersistentStorage } from './lib/storage'

// Chiede a Safari di non cancellare i dati dell'app quando lo spazio scarseggia.
void requestPersistentStorage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* HashRouter: funziona su GitHub Pages senza configurazioni del server */}
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
)
