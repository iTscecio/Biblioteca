import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell, PlainShell } from './components/AppShell'
import { HomePage } from './pages/HomePage'
import { LibraryPage } from './pages/LibraryPage'
import { AddPage } from './pages/AddPage'
import { SearchPage } from './pages/SearchPage'
import { ProfilePage } from './pages/ProfilePage'
import { BookFormPage } from './pages/BookFormPage'
import { BookDetailPage } from './pages/BookDetailPage'
import { StructurePage } from './pages/StructurePage'
import { SelectPage } from './pages/SelectPage'
import { CodiciPage } from './pages/CodiciPage'
import { BackupPage } from './pages/BackupPage'
import { DuplicatesPage } from './pages/DuplicatesPage'
import { StatsPage } from './pages/StatsPage'

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="libreria" element={<LibraryPage />} />
        <Route path="aggiungi" element={<AddPage />} />
        <Route path="cerca" element={<SearchPage />} />
        <Route path="profilo" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
      {/* Schermate a tutto schermo, senza barra in basso */}
      <Route element={<PlainShell />}>
        <Route path="libro/nuovo" element={<BookFormPage />} />
        <Route path="libro/:id" element={<BookDetailPage />} />
        <Route path="libro/:id/modifica" element={<BookFormPage />} />
        <Route path="struttura" element={<StructurePage />} />
        <Route path="seleziona" element={<SelectPage />} />
        <Route path="codici" element={<CodiciPage />} />
        <Route path="backup" element={<BackupPage />} />
        <Route path="doppioni" element={<DuplicatesPage />} />
        <Route path="statistiche" element={<StatsPage />} />
      </Route>
    </Routes>
  )
}
