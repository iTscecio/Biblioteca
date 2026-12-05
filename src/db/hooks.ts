import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import type { Book, Room, Unit } from './types'

/** Tutti i libri, dal più recente; si aggiorna da solo quando i dati cambiano. */
export function useBooks(): Book[] | undefined {
  return useLiveQuery(() => db.books.orderBy('createdAt').reverse().toArray(), [])
}

export function useBook(id: string | undefined): Book | null | undefined {
  return useLiveQuery(async () => (id ? ((await db.books.get(id)) ?? null) : null), [id])
}

export function useRooms(): Room[] | undefined {
  return useLiveQuery(() => db.rooms.orderBy('order').toArray(), [])
}

export function useUnits(): Unit[] | undefined {
  return useLiveQuery(() => db.units.orderBy('order').toArray(), [])
}

export function useBookCount(): number | undefined {
  return useLiveQuery(() => db.books.count(), [])
}

/** URL temporaneo della copertina salvata, liberato quando non serve più. */
export function useCoverUrl(coverId: string | undefined): string | undefined {
  const cover = useLiveQuery(async () => (coverId ? await db.covers.get(coverId) : undefined), [coverId])
  return useObjectUrl(cover?.blob)
}

export function useObjectUrl(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) {
      setUrl(undefined)
      return
    }
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url
}

export function useSavedFilters() {
  return useLiveQuery(() => db.savedFilters.orderBy('createdAt').reverse().toArray(), [])
}
