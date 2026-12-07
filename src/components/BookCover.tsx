import { useCoverUrl } from '../db/hooks'
import type { Book } from '../db/types'
import './BookCover.css'

const PALETTE: [string, string][] = [
  ['#2F5D46', '#FAF6EE'],
  ['#B5573A', '#FFF6EE'],
  ['#E9DCC3', '#2B2118'],
  ['#6B4A2F', '#F4EEE2'],
  ['#3E4A5C', '#F4EEE2'],
  ['#8C3B2E', '#FFF1E8'],
  ['#5E7A5A', '#F7F3EA'],
  ['#D8C7A6', '#2B2118'],
]

/** Colore stabile per un libro senza foto, scelto dal titolo. */
export function coverColors(title: string): [string, string] {
  let h = 0
  for (const ch of title) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return PALETTE[h % PALETTE.length]
}

type Props = {
  book: Pick<Book, 'title' | 'author' | 'coverId'>
  size?: 's' | 'm' | 'l' | 'fluid'
  /** URL già pronto (per esempio l'anteprima nel modulo). */
  src?: string
  /** Nome per la transizione animata tra schermate (la copertina «vola» al nuovo posto). */
  transitionName?: string
  /** Titolo da cui prendere il colore, se diverso (nel modulo, mentre si scrive). */
  colorFrom?: string
}

/** Copertina: la foto se c'è, altrimenti una copertina tipografica con titolo e autore. */
export function BookCover({ book, size = 'm', src, transitionName, colorFrom }: Props) {
  const saved = useCoverUrl(src ? undefined : book.coverId)
  const url = src ?? saved
  const [bg, fg] = coverColors(colorFrom ?? (book.title || '?'))
  return (
    <span
      className={`cover cover--${size}`}
      style={{ ...(url ? {} : { background: bg, color: fg }), ...(transitionName ? { viewTransitionName: transitionName } : {}) }}
      aria-hidden="true"
    >
      {url ? (
        <img src={url} alt="" className="cover__img" />
      ) : (
        <>
          <span className="cover__title">{book.title || 'Senza titolo'}</span>
          {size !== 's' && <span className="cover__author">{book.author}</span>}
        </>
      )}
    </span>
  )
}
