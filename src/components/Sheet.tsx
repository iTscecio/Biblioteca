import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { motionMs } from '../lib/motion'
import './Sheet.css'

type Props = {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
  /** Ruolo per le conferme importanti (lettore di schermo). */
  role?: 'dialog' | 'alertdialog'
}

const CLOSE_MS = 240

/**
 * Foglio che sale dal basso. Si chiude toccando fuori, con Esc
 * o trascinandolo verso il basso dalla maniglia.
 */
export function Sheet({ open, onClose, title, children, footer, role = 'dialog' }: Props) {
  const [mounted, setMounted] = useState(open)
  const [closing, setClosing] = useState(false)
  const [drag, setDrag] = useState(0)
  const [dragging, setDragging] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)
  const startY = useRef<number | null>(null)
  const titleId = useId()

  // Apertura e chiusura con animazione.
  useEffect(() => {
    if (open) {
      setMounted(true)
      setClosing(false)
      setDrag(0)
      return
    }
    if (!mounted) return
    setClosing(true)
    const t = setTimeout(() => {
      setMounted(false)
      setClosing(false)
      setDrag(0)
    }, motionMs(CLOSE_MS))
    return () => clearTimeout(t)
  }, [open, mounted])

  // Esc, focus e blocco dello scorrimento della pagina sotto.
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    requestAnimationFrame(() => panelRef.current?.focus())
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      previous?.focus?.()
    }
  }, [open, onClose])

  if (!mounted) return null

  const onPointerDown = (e: React.PointerEvent) => {
    startY.current = e.clientY
    setDragging(true)
    ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (startY.current == null) return
    setDrag(Math.max(0, e.clientY - startY.current))
  }
  const onPointerUp = () => {
    if (startY.current == null) return
    startY.current = null
    setDragging(false)
    if (drag > 90) onClose()
    else setDrag(0)
  }

  return createPortal(
    <div className={`sheet-layer${closing ? ' is-closing' : ''}`}>
      <div className="sheet-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        className="sheet"
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={{ ['--drag' as string]: `${drag}px`, transform: drag ? `translateY(${drag}px)` : undefined, transition: dragging ? 'none' : undefined }}
      >
        <div
          className="sheet__grab"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          aria-hidden="true"
        >
          <span />
        </div>
        <div className="sheet__head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="sheet__close pressable" onClick={onClose}>
            Chiudi
          </button>
        </div>
        <div className="sheet__body">{children}</div>
        {footer && <div className="sheet__footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

type ConfirmProps = {
  open: boolean
  title: string
  message: ReactNode
  confirmLabel: string
  destructive?: boolean
  onConfirm: () => void | Promise<void>
  onCancel: () => void
}

/** Richiesta di conferma prima di un'azione importante (per esempio un'eliminazione). */
export function ConfirmSheet({ open, title, message, confirmLabel, destructive, onConfirm, onCancel }: ConfirmProps) {
  const [busy, setBusy] = useState(false)
  return (
    <Sheet
      open={open}
      onClose={onCancel}
      title={title}
      role="alertdialog"
      footer={
        <>
          <button
            type="button"
            className={`btn ${destructive ? 'btn--danger' : 'btn--primary'} btn--block pressable`}
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await onConfirm()
              } finally {
                setBusy(false)
              }
            }}
          >
            {confirmLabel}
          </button>
          <button type="button" className="btn btn--soft btn--block pressable" onClick={onCancel}>
            Annulla
          </button>
        </>
      }
    >
      <div className="confirm__message">{message}</div>
    </Sheet>
  )
}
