import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BarcodeCamera } from '../components/BarcodeCamera'
import { BookCover } from '../components/BookCover'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/Sheet'
import { locationLabel } from '../db/books'
import { isClub, newScan, resolveScan, scanDetails, type ScanItem } from '../db/codici'
import { useBook, useRooms, useUnits } from '../db/hooks'
import { READING_LABELS, type Book } from '../db/types'
import { isClubCode, normalizeIsbn } from '../lib/isbn'
import type { FormPrefill } from './BookFormPage'
import './codici.css'
import './search.css'

const UNSURE: Partial<Record<ScanItem['status'], string>> = {
  none: 'Questo codice non è tra i tuoi libri, e non è nemmeno nei cataloghi. Se il tuo libro è salvato senza codice, cercalo dal titolo.',
  offline: 'Questo codice non è tra i tuoi libri, ma i cataloghi non rispondono e non posso controllare il titolo.',
  club: 'È un’edizione club e questo codice non è tra i tuoi libri. Se il tuo libro è salvato senza codice, cercalo dal titolo.',
}

/** «Ce l'ho già?»: cerca un libro inquadrando il codice a barre (IMPR-031). Non salva niente. */
export function FindByCodeSheet({ open, onClose, onWhere }: { open: boolean; onClose: () => void; onWhere: (b: Book) => void }) {
  const navigate = useNavigate()
  const rooms = useRooms()
  const units = useUnits()
  const [typed, setTyped] = useState('')
  const [notice, setNotice] = useState<string>()
  const [item, setItem] = useState<ScanItem>()
  const own = useBook(item?.dupOfId)
  const run = useRef(0)

  const restart = () => {
    run.current++
    setTyped('')
    setNotice(undefined)
    setItem(undefined)
  }
  useEffect(() => {
    if (open) restart()
    else run.current++
  }, [open])

  async function search(code: string) {
    const n = ++run.current
    const wait = newScan(code)
    setNotice(undefined)
    setItem(wait)
    const done = await resolveScan(wait).catch((): ScanItem => ({ ...wait, status: 'offline' }))
    // Nel frattempo il foglio è stato chiuso o si è letto un altro codice.
    if (n !== run.current) return
    setItem(done)
    if (done.status !== 'ok') return
    const more = await scanDetails(done).catch(() => undefined)
    if (more && n === run.current) setItem({ ...done, ...more })
  }
  const read = (raw: string) => {
    const { value, valid } = normalizeIsbn(raw)
    if (valid && (/^97[89]/.test(value) || isClubCode(value))) void search(value)
    else setNotice('Questo non è il codice di un libro: cerca quello che comincia con 978 o 979.')
  }

  const add = () => {
    if (!item) return
    const { title, author, publisher, year, genre, pages } = item
    const book: FormPrefill = { title, author, publisher, year, genre, pages, ...(isClub(item) ? { clubCode: item.isbn } : { isbn: item.isbn }) }
    onClose()
    navigate('/libro/nuovo', { state: { book } })
  }

  const mine = item?.status === 'dup' && own?.id === item.dupOfId ? own : undefined
  const missing = item?.status === 'ok'
  const unsure = item && UNSURE[item.status]
  const title = mine ? 'Sì, ce l’hai' : missing ? 'No, non ce l’hai' : unsure ? 'Non sono sicuro' : 'Ce l’ho già?'
  const where = mine ? locationLabel(mine, units, rooms) : undefined
  const meta = mine ? [mine.readingStatus && READING_LABELS[mine.readingStatus], mine.genre, mine.copies > 1 && `${mine.copies} copie`] : [item?.publisher, item?.year, item?.genre, item?.pages && `${item.pages} pagine`]
  const note = mine?.sample ? 'È uno dei libri di esempio.' : mine?.isbn && item && !isClub(item) && mine.isbn !== item.isbn ? 'Il tuo è un’altra edizione.' : undefined

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        mine || missing || unsure ? (
          <>
            {mine && where && (
              <button type="button" className="btn btn--primary btn--block pressable" onClick={() => (onClose(), onWhere(mine))}>
                Mostrami dov’è
              </button>
            )}
            {mine && (
              <button type="button" className={`btn ${where ? 'btn--soft' : 'btn--primary'} btn--block pressable`} onClick={() => (onClose(), navigate(`/libro/${mine.id}`))}>
                Apri la scheda
              </button>
            )}
            {item?.status === 'offline' && (
              <button type="button" className="btn btn--primary btn--block pressable" onClick={() => search(item.isbn)}>
                Riprova
              </button>
            )}
            {!mine && (
              <button type="button" className={`btn ${missing ? 'btn--primary' : 'btn--soft'} btn--block pressable`} onClick={add}>
                {missing ? 'Aggiungilo' : 'Aggiungilo a mano'}
              </button>
            )}
            <button type="button" className="btn btn--soft btn--block pressable" onClick={restart}>
              Inquadra un altro libro
            </button>
          </>
        ) : undefined
      }
    >
      <div className="club">
        {!item && (
          <>
            <p className="codici__help">Inquadra il codice a barre sul retro del libro.</p>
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
              <label className="field" htmlFor="cerca-codice">
                Oppure scrivi il codice
              </label>
              <div className="club__search">
                <input id="cerca-codice" className="input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="978…" autoComplete="off" />
                <button type="submit" className="btn btn--soft pressable" disabled={!typed.trim()}>
                  Cerca
                </button>
              </div>
            </form>
          </>
        )}
        {item && !mine && !missing && !unsure && (
          <p className="codici__help" role="status">
            Lo cerco…
          </p>
        )}
        {unsure && (
          <p className="codici__help" role="status">
            {unsure}
          </p>
        )}
        {(mine || missing) && item && (
          <div className={`found${mine ? ' found--yes' : ''}`} role="status">
            <BookCover book={mine ?? item} />
            <div className="found__text">
              <b>{mine?.title ?? item.title}</b>
              <span>{mine?.author ?? item.author}</span>
              <span>{meta.filter(Boolean).join(' · ')}</span>
              {note && <span>{note}</span>}
              {mine && (
                <span className="found__where">
                  <Icon name="pin" size={18} />
                  <span>{where ?? 'Senza posizione'}</span>
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </Sheet>
  )
}
