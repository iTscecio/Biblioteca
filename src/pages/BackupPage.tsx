import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { ConfirmSheet, Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { useBooks, useRooms, useUnits } from '../db/hooks'
import { BackupError, createBackup, lastBackupLabel, markBackupDone, mergeBackup, parseBackup, replaceWithBackup, type Backup } from '../db/backup'
import { booksCsv } from '../lib/csv'
import { download, shareFile } from '../lib/share'
import { pluralBooks } from '../lib/text'
import './codici.css'

export function BackupPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const books = useBooks()
  const rooms = useRooms()
  const units = useUnits()
  const [last, setLast] = useState(lastBackupLabel)
  const [busy, setBusy] = useState(false)
  /** Backup già preparato, in attesa di un altro tocco per aprire Condividi. */
  const [ready, setReady] = useState<File>()
  const [error, setError] = useState<string>()
  const [found, setFound] = useState<Backup>()
  const [step, setStep] = useState<'choose' | 'replace'>()
  const input = useRef<HTMLInputElement>(null)

  async function save() {
    setError(undefined)
    setBusy(true)
    try {
      const file = ready ?? (await createBackup())
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] })
        } catch (e) {
          const name = (e as Error).name
          if (name === 'AbortError') return setReady(undefined)
          // Con tante copertine la preparazione è lunga e Safari vuole un nuovo tocco.
          if (name === 'NotAllowedError' && !ready) return setReady(file)
          throw e
        }
      } else download(file)
      setReady(undefined)
      markBackupDone()
      setLast(lastBackupLabel())
      toast('Backup creato')
    } catch (e) {
      console.error(e)
      setReady(undefined)
      setError('Non sono riuscito a creare il backup. I tuoi libri sono al sicuro: riprova.')
    } finally {
      setBusy(false)
    }
  }

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setError(undefined)
    try {
      setFound(parseBackup(await f.text()))
      setStep('choose')
    } catch (err) {
      setError(err instanceof BackupError ? err.message : 'Non riesco a leggere questo file.')
    }
  }

  async function restore(how: 'merge' | 'replace') {
    if (!found) return
    setBusy(true)
    try {
      const n = how === 'merge' ? await mergeBackup(found) : await replaceWithBackup(found)
      toast(how === 'replace' ? `Ripristinati ${pluralBooks(n)}` : n ? `Aggiunti ${pluralBooks(n)}` : 'Li avevi già tutti')
      setStep(undefined)
      navigate('/libreria')
    } catch (e) {
      console.error(e)
      setStep(undefined)
      setError('Il ripristino non è riuscito: i tuoi libri sono rimasti com’erano.')
    } finally {
      setBusy(false)
    }
  }

  /** Elenco per Excel (IMPR-021): senza i libri di esempio. */
  async function exportList() {
    if (!books || !rooms || !units) return
    const own = books.filter((b) => !b.sample)
    if (!own.length) return toast('Aggiungi prima un libro')
    setError(undefined)
    setBusy(true)
    try {
      if (await shareFile(booksCsv(own, units, rooms))) toast(`Elenco creato: ${pluralBooks(own.length)}`)
    } catch (e) {
      console.error(e)
      setError('Non sono riuscito a creare l’elenco. Riprova.')
    } finally {
      setBusy(false)
    }
  }

  const here = books?.length ?? 0
  return (
    <div className="page-enter">
      <header className="codici__top">
        <button type="button" className="codici__again" onClick={() => navigate('/profilo')}>
          <Icon name="back" size={22} />
          Profilo
        </button>
      </header>
      <div className="backup">
        <div className="backup__intro">
          <h1>Backup</h1>
          <p>I tuoi libri stanno solo su questo iPhone. Con un backup li ritrovi anche se lo cambi o lo perdi.</p>
        </div>
        {error && (
          <p className="backup__error" role="alert">
            {error}
          </p>
        )}
        <section className="card backup__card">
          <p className="backup__last">
            <small>Ultimo backup</small>
            <b>{last}</b>
          </p>
          <p>Dentro ci sono libri, copertine, stanze, mobili e filtri salvati.</p>
          <button type="button" className="btn btn--primary btn--block pressable" disabled={busy} onClick={save}>
            {busy ? 'Lo preparo…' : ready ? 'È pronto: tocca per salvarlo' : 'Salva un backup'}
          </button>
          <p className="backup__hint">Si apre Condividi: scegli «Salva su File», poi iCloud Drive.</p>
        </section>
        <button type="button" className="option option--link backup__option pressable" disabled={busy} onClick={() => input.current?.click()}>
          <span className="option__body">
            <span className="option__title">Ripristina da un backup</span>
            <span className="option__text">Scegli il file salvato in iCloud Drive</span>
          </span>
          <Icon name="chevron" size={18} />
        </button>
        <input ref={input} type="file" accept=".json,application/json" hidden onChange={pick} data-testid="backup-file" />
        <h2 className="backup__title">Elenco per Excel</h2>
        <button type="button" className="option option--link backup__option pressable" disabled={busy} onClick={exportList}>
          <span className="option__body">
            <span className="option__title">Esporta l’elenco dei libri</span>
            <span className="option__text">Una tabella da aprire con Excel o Numbers. Non sostituisce il backup.</span>
          </span>
          <Icon name="chevron" size={18} />
        </button>
      </div>

      <Sheet open={step === 'choose'} onClose={() => setStep(undefined)} title="Ripristinare questo backup?">
        <div className="backup__choices">
          <p>
            Contiene {pluralBooks(found?.books.length ?? 0)}
            {found?.createdAt ? ` ed è del ${new Date(found.createdAt).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}. Su questo telefono ora {here === 1 ? 'c’è 1 libro' : `ci sono ${here} libri`}.
          </p>
          <button type="button" className="backup__choice backup__choice--main pressable" disabled={busy} onClick={() => restore('merge')}>
            Aggiungi quelli che mancano
            <small>I libri che hai restano, niente doppioni</small>
          </button>
          <button type="button" className="backup__choice pressable" disabled={busy} onClick={() => setStep('replace')}>
            Sostituisci tutto
            <small>Torna com’era nel backup. Chiede conferma</small>
          </button>
        </div>
      </Sheet>
      <ConfirmSheet
        open={step === 'replace'}
        title="Sostituire tutto?"
        destructive
        confirmLabel="Sostituisci tutto"
        message={`Libri, stanze e mobili di questo telefono (${pluralBooks(here)}) vengono cancellati e al loro posto torna il backup (${pluralBooks(found?.books.length ?? 0)}). Non si può annullare.`}
        onCancel={() => setStep(undefined)}
        onConfirm={() => restore('replace')}
      />
    </div>
  )
}
