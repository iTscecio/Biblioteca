import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { prefersReducedMotion } from '../lib/motion'
import { pluralBooks } from '../lib/text'
import './ReadingCorner.css'

const SPINES = ['#2F5D46', '#B5573A', '#C9B48F', '#3E4A5C', '#8C3B2E', '#5E7A5A', '#D8C7A6', '#6B4A2F']

/** Il numero sale fino al valore con un breve effetto (fermo con «Riduci movimento»). */
function useCountUp(target: number): number {
  const [value, setValue] = useState(target)
  useEffect(() => {
    if (prefersReducedMotion() || target === 0) {
      setValue(target)
      return
    }
    let raf = 0
    const start = performance.now()
    const from = 0
    const dur = 700
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / dur)
      const eased = 1 - Math.pow(1 - p, 3)
      setValue(Math.round(from + (target - from) * eased))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target])
  return value
}

/**
 * Angolo lettura della Home (IMPR-005): camino acceso, poltrona e libreria,
 * con il numero dei libri. Tutto in CSS: leggero e disponibile anche offline.
 */
export function ReadingCorner({ count }: { count: number | undefined }) {
  const shown = useCountUp(count ?? 0)
  return (
    <Link to="/libreria" className="corner-scene pressable" aria-label={`Apri la libreria: ${pluralBooks(count ?? 0)}`}>
      <span className="corner-scene__glow" aria-hidden="true" />

      <div className="corner-scene__plaque">
        <p className="corner-scene__count">{count === undefined ? '…' : shown}</p>
        <p className="corner-scene__label">{count === 1 ? 'libro catalogato' : 'libri catalogati'}</p>
      </div>

      <div className="fireplace" aria-hidden="true">
        <div className="fireplace__mantel" />
        <div className="fireplace__decor">
          <span style={{ height: 26, background: '#2F5D46' }} />
          <span style={{ height: 30, background: '#B5573A', width: 10 }} />
          <span style={{ height: 24, background: '#E9DCC3', width: 7 }} />
          <span className="fireplace__plant" />
        </div>
        <div className="fireplace__stone" />
        <div className="fireplace__box">
          <span className="flame flame--1" />
          <span className="flame flame--2" />
          <span className="flame flame--3" />
          <span className="flame flame--4" />
          <span className="fireplace__embers" />
          <span className="log log--l" />
          <span className="log log--r" />
          <span className="spark spark--1" />
          <span className="spark spark--2" />
          <span className="spark spark--3" />
        </div>
      </div>

      <div className="armchair" aria-hidden="true">
        <span className="armchair__back" />
        <span className="armchair__arm armchair__arm--l" />
        <span className="armchair__arm armchair__arm--r" />
        <span className="armchair__seat" />
        <span className="armchair__book" />
        <span className="armchair__leg armchair__leg--l" />
        <span className="armchair__leg armchair__leg--r" />
      </div>

      <div className="mini-case" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((r) => (
          <div key={r} className="mini-case__shelf">
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i} style={{ width: 5 + ((i + r) % 3), height: 16 + ((i * 7 + r * 5) % 14), background: SPINES[(i + r * 2) % SPINES.length] }} />
            ))}
          </div>
        ))}
      </div>

      <span className="corner-scene__floor" aria-hidden="true" />
      <span className="corner-scene__cta">Apri la libreria ›</span>
    </Link>
  )
}
