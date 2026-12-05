import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { motionMs } from '../lib/motion'

type ToastState = { id: number; text: string; leaving: boolean } | null

const ToastContext = createContext<(text: string) => void>(() => {})

/** Avvisi brevi in basso («Libro salvato»), letti anche da VoiceOver. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState>(null)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])

  const show = useCallback((text: string) => {
    timers.current.forEach(clearTimeout)
    const id = Date.now()
    setToast({ id, text, leaving: false })
    timers.current = [
      setTimeout(() => setToast((t) => (t && t.id === id ? { ...t, leaving: true } : t)), 2600),
      setTimeout(() => setToast((t) => (t && t.id === id ? null : t)), 2600 + motionMs(220)),
    ]
  }, [])

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {toast && (
          <div key={toast.id} className={`toast${toast.leaving ? ' is-leaving' : ''}`}>
            {toast.text}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext)
