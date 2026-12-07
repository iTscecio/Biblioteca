import { Link } from 'react-router-dom'
import { BookCover } from './BookCover'
import { Icon } from './Icon'
import type { Book } from '../db/types'
import { READING_LABELS } from '../db/types'

export function BookRow({ book, where, showWhere = false }: { book: Book; where?: string; showWhere?: boolean }) {
  const meta = [book.genre, book.readingStatus && READING_LABELS[book.readingStatus]].filter(Boolean).join(' · ')
  return (
    <Link to={`/libro/${book.id}`} viewTransition className="book-row pressable">
      <BookCover book={book} size="s" transitionName={`cover-${book.id}`} />
      <span className="book-row__text">
        <span className="book-row__title">{book.title}</span>
        <span className="book-row__author">
          {book.author}
          {book.copies > 1 && ` · ${book.copies} copie`}
        </span>
        {meta && <span className="book-row__meta">{meta}</span>}
        {(where || showWhere) && <span className={`book-row__where${where ? '' : ' is-none'}`}>{where ?? 'Senza posizione'}</span>}
      </span>
      <Icon name="chevron" size={18} />
    </Link>
  )
}
