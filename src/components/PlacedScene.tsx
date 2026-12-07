import { useEffect, useRef } from 'react'
import type { Book } from '../db/types'
import { coverColors } from './BookCover'

type Props = { title: string; where?: string; neighbours: Book[]; onDone: () => void }

/** Il libro appena aggiunto scende accanto ai suoi vicini di ripiano. Un tocco la salta. */
export function PlacedScene({ title, where, neighbours, onDone }: Props) {
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  }, [onDone])
  useEffect(() => {
    const t = setTimeout(() => done.current(), 2100)
    return () => clearTimeout(t)
  }, [])
  const [background, color] = coverColors(title)
  return (
    <button type="button" className="placed" onClick={() => done.current()}>
      <span className="placed__shelf" aria-hidden="true">
        {neighbours.slice(0, 5).map((b, i) => (
          <span key={b.id} style={{ height: 140 + ((i * 14) % 30), background: coverColors(b.title)[0] }} />
        ))}
        <span className="placed__book" style={{ background, color }}>
          <b>{title}</b>
        </span>
      </span>
      <span className="placed__title" role="status">
        {where ? 'Al suo posto' : 'In libreria'}
      </span>
      <span className="placed__where">{where ?? 'Senza posizione, per ora'}</span>
    </button>
  )
}
