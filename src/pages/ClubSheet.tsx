import { useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { Option } from '../components/Option'
import { Sheet } from '../components/Sheet'
import type { ScanItem } from '../db/codici'
import { searchWords } from '../lib/shelf/catalog'
import { readCover } from '../lib/shelf/cover'
import type { Candidate } from '../lib/shelf/match'

type Props = { item?: ScanItem; onClose: () => void; onApply: (title: string, author: string) => void; onRemove: (isbn: string) => void }

/** Libro di un club (Euroclub, Mondolibri…): niente ISBN, il titolo si trova dalla copertina o da qualche parola. */
export function ClubSheet({ item, onClose, onApply, onRemove }: Props) {
  const [words, setWords] = useState('')
  const [busy, setBusy] = useState<'photo' | 'search'>()
  const [found, setFound] = useState<Candidate[]>()
  const [pick, setPick] = useState<string>('')
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [error, setError] = useState<string>()
  const photo = useRef<HTMLInputElement>(null)
  const job = useRef<AbortController>(undefined)

  useEffect(() => {
    setWords('')
    setBusy(undefined)
    setFound(undefined)
    setPick('')
    setTitle('')
    setAuthor('')
    setError(undefined)
    return () => job.current?.abort()
  }, [item?.isbn])

  async function run(kind: 'photo' | 'search', work: (signal: AbortSignal) => Promise<Candidate[]>) {
    job.current?.abort()
    const ctrl = new AbortController()
    job.current = ctrl
    setBusy(kind)
    setError(undefined)
    setFound(undefined)
    try {
      const list = await work(ctrl.signal)
      if (ctrl.signal.aborted) return
      setFound(list)
      // Nessuna scelta al posto dell'utente, a meno che non resti solo la scrittura a mano.
      setPick(list.length ? '' : 'manual')
    } catch (e) {
      if (ctrl.signal.aborted) return
      console.error(e)
      setFound([])
      setPick('manual')
      setError(kind === 'photo' ? 'Non sono riuscito a cercare il libro. Riprova, oppure scrivi titolo e autore.' : 'I cataloghi non rispondono. Riprova tra poco, oppure scrivi titolo e autore.')
    } finally {
      if (!ctrl.signal.aborted) setBusy(undefined)
    }
  }

  const onPhoto = (file: File) =>
    run('photo', async (signal) => {
      const r = await readCover(file, signal)
      if (signal.aborted) return []
      setWords(r.read)
      setTitle(r.guess.title)
      setAuthor(r.guess.author)
      return r.found
    })

  const chosen = found?.find((c) => c.key === pick)
  const final = pick === 'manual' ? { title: title.trim(), author: author.trim() } : chosen
  return (
    <Sheet
      open={!!item}
      onClose={onClose}
      title="Edizione club"
      footer={
        <>
          <button type="button" className="btn btn--primary btn--block pressable" disabled={!final?.title || !final.author || !!busy} onClick={() => final && onApply(final.title, final.author)}>
            Usa questo libro
          </button>
          <button type="button" className="link-btn link-btn--danger" onClick={() => item && onRemove(item.isbn)}>
            Togli dalla lista
          </button>
        </>
      }
    >
      <div className="club">
        <p className="codici__help">I libri dei club, come Euroclub e Mondolibri, non hanno l’ISBN. Fammi vedere la copertina e cerco il titolo.</p>
        <button type="button" className="btn btn--soft btn--block pressable" disabled={!!busy} onClick={() => photo.current?.click()}>
          <Icon name="camera" size={20} />
          {busy === 'photo' ? 'Leggo la copertina…' : found ? 'Rifai la foto' : 'Fotografa la copertina'}
        </button>
        <input
          ref={photo}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          data-testid="club-foto"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void onPhoto(f)
          }}
        />
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (words.trim().length >= 3) void run('search', (signal) => searchWords(words, signal))
          }}
        >
          <label className="field" htmlFor="club-parole">
            Oppure scrivi titolo e autore
          </label>
          <div className="club__search">
            <input id="club-parole" className="input" type="search" enterKeyHint="search" value={words} onChange={(e) => setWords(e.target.value)} placeholder="Per esempio: shining king" autoComplete="off" />
            <button type="submit" className="btn btn--soft pressable" disabled={words.trim().length < 3 || !!busy}>
              {busy === 'search' ? 'Cerco…' : 'Cerca'}
            </button>
          </div>
        </form>
        <div aria-live="polite" className="club">
          {error && <p className="foto__note">{error}</p>}
          {found && !found.length && !error && <p className="foto__note">Non l’ho trovato: scrivi titolo e autore qui sotto.</p>}
          {!!found?.length && (
            <div className="fix__options" role="radiogroup" aria-label="È uno di questi?">
              <p className="fix__label">È uno di questi?</p>
              {found.map((c) => (
                <Option key={c.key} on={pick === c.key} onPick={() => setPick(c.key)} title={c.title} sub={c.author} />
              ))}
              <Option on={pick === 'manual'} onPick={() => setPick('manual')} title="Nessuno di questi" sub="Scrivo io titolo e autore" />
            </div>
          )}
          {pick === 'manual' && (
            <div className="fix__manual">
              <label className="field">
                Titolo
                <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Il titolo del libro" />
              </label>
              <label className="field">
                Autore
                <input className="input" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Nome e cognome" />
              </label>
            </div>
          )}
        </div>
        <p className="codici__help">Codice {item?.isbn}. Lo salvo con il libro: la prossima volta lo riconosco.</p>
      </div>
    </Sheet>
  )
}
