import { useEffect, useRef, useState } from 'react'
import { BarcodeCamera } from '../components/BarcodeCamera'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { applyCompletion, findCompletion, type Addition, type Completion } from '../db/complete'
import type { Book } from '../db/types'
import { formatIsbn, isClubCode, normalizeIsbn } from '../lib/isbn'
import './codici.css'

const LABELS: [keyof Addition, string][] = [
  ['publisher', 'Casa editrice'],
  ['year', 'Anno'],
  ['pages', 'Pagine'],
  ['genre', 'Genere'],
  ['isbn', 'ISBN'],
  ['clubCode', 'Codice del club'],
]
const show = (k: keyof Addition, v: string | number) => (k === 'isbn' ? formatIsbn(String(v)) : String(v))

/** Completa un libro salvato partendo dal codice a barre: aggiunge solo quello che manca. */
export function CompleteSheet({ book, open, onClose }: { book: Book; open: boolean; onClose: () => void }) {
  const toast = useToast()
  const [step, setStep] = useState<'scan' | 'search' | 'offline' | 'result'>('scan')
  const [code, setCode] = useState('')
  const [typed, setTyped] = useState('')
  const [notice, setNotice] = useState<string>()
  const [result, setResult] = useState<Completion>()
  const run = useRef(0)

  async function search(value: string) {
    const n = ++run.current
    setCode(value)
    setNotice(undefined)
    setStep('search')
    const r = await findCompletion(book, value).catch(() => null)
    // Nel frattempo il foglio è stato chiuso o si è letto un altro codice.
    if (n !== run.current) return
    setResult(r ?? undefined)
    setStep(r ? 'result' : 'offline')
  }

  useEffect(() => {
    if (!open) {
      run.current++
      return
    }
    setTyped('')
    setNotice(undefined)
    setResult(undefined)
    // Il codice c'è già: non serve inquadrarlo.
    if (book.isbn && normalizeIsbn(book.isbn).valid) void search(book.isbn)
    else setStep('scan')
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const read = (raw: string) => {
    const { value, valid } = normalizeIsbn(raw)
    if (valid && (/^97[89]/.test(value) || isClubCode(value))) void search(value)
    else setNotice('Questo non è il codice di un libro: cerca quello che comincia con 978 o 979.')
  }
  const rows = LABELS.filter(([k]) => result?.add[k])
  const kept = LABELS.filter(([k]) => book[k])
  const blocked = !!result?.takenBy
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Completa «${book.title}»`}
      footer={
        step === 'result' ? (
          <>
            {!!rows.length && !blocked && (
              <button
                type="button"
                className="btn btn--primary btn--block pressable"
                onClick={async () => {
                  if (!result) return
                  await applyCompletion(book.id, result.add)
                  toast('Libro completato')
                  onClose()
                }}
              >
                {result?.other ? 'È lo stesso libro: salva' : 'Salva questi dati'}
              </button>
            )}
            <button type="button" className="btn btn--soft btn--block pressable" onClick={() => setStep('scan')}>
              Inquadra un altro codice
            </button>
          </>
        ) : undefined
      }
    >
      <div className="club complete">
        {step === 'scan' && (
          <>
            <p className="codici__help">Inquadra il codice a barre sul retro. Aggiungo solo quello che manca.</p>
            {open && <BarcodeCamera onCode={read} />}
            {notice && (
              <p className="foto__note" role="status">
                {notice}
              </p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                read(typed)
              }}
            >
              <label className="field" htmlFor="completa-codice">
                Oppure scrivi il codice
              </label>
              <div className="club__search">
                <input id="completa-codice" className="input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="978…" autoComplete="off" />
                <button type="submit" className="btn btn--soft pressable" disabled={!typed.trim()}>
                  Cerca
                </button>
              </div>
            </form>
          </>
        )}
        {step === 'search' && (
          <p className="codici__help" role="status">
            Cerco i dati del libro…
          </p>
        )}
        {step === 'offline' && (
          <>
            <p className="foto__note" role="alert">
              I cataloghi non rispondono. Controlla la connessione e riprova.
            </p>
            <button type="button" className="btn btn--soft btn--block pressable" onClick={() => search(code)}>
              Riprova
            </button>
          </>
        )}
        {step === 'result' && result && (
          <>
            {result.takenBy && <p className="foto__note">Questo codice è già sul libro «{result.takenBy}».</p>}
            {result.other && (
              <p className="foto__note">
                Attenzione: per il catalogo questo codice è di «{result.other.title}» di {result.other.author}.
              </p>
            )}
            {result.unknown && <p className="codici__help">Il libro non è nei cataloghi: posso salvare solo il codice.</p>}
            {!rows.length && !blocked && <p className="codici__help">Non ho trovato altri dati da aggiungere.</p>}
            {!!rows.length && !blocked && (
              <section>
                <h3>Aggiungo</h3>
                <dl className="complete__rows complete__rows--new">
                  {rows.map(([k, label]) => (
                    <div key={k}>
                      <dt>{label}</dt>
                      <dd>{show(k, result.add[k]!)}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
            <section>
              <h3>Resta com’è</h3>
              <dl className="complete__rows">
                <div>
                  <dt>Titolo</dt>
                  <dd>{book.title}</dd>
                </div>
                <div>
                  <dt>Autore</dt>
                  <dd>{book.author}</dd>
                </div>
                {kept.map(([k, label]) => (
                  <div key={k}>
                    <dt>{label}</dt>
                    <dd>{show(k, book[k]!)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </>
        )}
      </div>
    </Sheet>
  )
}
