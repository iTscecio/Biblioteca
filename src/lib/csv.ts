import { READING_LABELS, type Book, type Room, type Unit } from '../db/types'
import { formatIsbn } from './isbn'
import { sortBooks } from './sort'
import { ageLabel } from './text'

const HEAD = ['Titolo', 'Autore', 'Genere', 'Casa editrice', 'Anno', 'Pagine', 'ISBN', 'Codice club', 'Età', 'Lettura', 'Copie', 'Stanza', 'Mobile', 'Vano', 'Posto da sinistra', 'Note', 'Aggiunto il']

function field(v: string | number | undefined): string {
  if (v == null) return ''
  if (typeof v === 'number') return String(v)
  let s = v.replace(/\s+/g, ' ').trim()
  // Un testo che comincia così Excel lo prenderebbe per una formula.
  if (/^[=+\-@]/.test(s)) s = `'${s}`
  return /[";]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Elenco dei libri per Excel e Numbers: punto e virgola e BOM, come li vuole Excel in italiano. */
export function booksCsvText(books: Book[], units: Unit[], rooms: Room[]): string {
  const rows = sortBooks(books, 'titolo').map((b) => {
    const unit = units.find((u) => u.id === b.unitId)
    const room = rooms.find((r) => r.id === unit?.roomId)
    return [
      b.title,
      b.author,
      b.genre,
      b.publisher,
      b.year,
      b.pages,
      // Con i trattini resta un testo: Excel trasformerebbe 13 cifre in 9,78E+12.
      b.isbn && formatIsbn(b.isbn),
      b.clubCode && `${b.clubCode.slice(0, 7)} ${b.clubCode.slice(7)}`,
      ageLabel(b.ageMin, b.ageMax),
      b.readingStatus && READING_LABELS[b.readingStatus],
      b.copies,
      room?.name,
      unit?.name,
      unit && unit.kind !== 'mensola' ? b.cell : undefined,
      unit && b.slot,
      b.notes,
      new Date(b.createdAt).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' }),
    ]
  })
  return '﻿' + [HEAD, ...rows].map((r) => r.map(field).join(';')).join('\r\n') + '\r\n'
}

export function booksCsv(books: Book[], units: Unit[], rooms: Room[], now = new Date()): File {
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  return new File([booksCsvText(books, units, rooms)], `Biblioteca elenco ${day}.csv`, { type: 'text/csv' })
}
