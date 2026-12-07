import { useEffect, useRef, useState } from 'react'
import { isClubCode } from '../lib/isbn'
import { startScanner } from '../lib/scanner'
import '../pages/codici.css'

type Props = { onCode: (code: string) => void; /** Cambia a ogni lettura: fa «battere» la cornice. */ flash?: string; tone?: string; /** Mentre si sceglie il ripiano non si legge niente. */ paused?: boolean }

/** Riquadro con la fotocamera che legge i codici a barre. Si spegne da solo quando sparisce. */
export function BarcodeCamera({ onCode, flash, tone = 'idle', paused = false }: Props) {
  const [camera, setCamera] = useState<'starting' | 'on' | 'denied' | 'error'>('starting')
  const [attempt, setAttempt] = useState(0)
  const video = useRef<HTMLVideoElement>(null)
  const handler = useRef(onCode)
  const stop = useRef(paused)
  useEffect(() => {
    handler.current = onCode
    stop.current = paused
  }, [onCode, paused])

  useEffect(() => {
    const el = video.current
    if (!el) return
    const ctrl = new AbortController()
    setCamera('starting')
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamera('error')
      return
    }
    const onPlay = () => setCamera('on')
    el.addEventListener('playing', onPlay)
    /** Ultimo codice visto: finché resta inquadrato non si ripete. */
    let inView = ''
    let club = { code: '', times: 0 }
    const onRead = (code: string) => {
      if (stop.current || code === inView) return
      // Un codice che non è un ISBN si accetta solo se resta inquadrato: magari l'ISBN è lì accanto.
      if (isClubCode(code)) {
        club = { code, times: club.code === code ? club.times + 1 : 1 }
        if (club.times < 4) return
      }
      inView = code
      handler.current(code)
    }
    startScanner(el, onRead, ctrl.signal).catch((e: Error) => {
      if (ctrl.signal.aborted) return
      ctrl.abort()
      console.error(e)
      setCamera(e.name === 'NotAllowedError' ? 'denied' : 'error')
    })
    // Tornando nell'app dopo una telefonata il video può essere fermo: si riaccende.
    const onVisible = () => document.visibilityState === 'visible' && setAttempt((n) => n + 1)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      ctrl.abort()
      el.removeEventListener('playing', onPlay)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [attempt])

  return (
    <div className={`codici__camera codici__camera--${tone}`}>
      <video ref={video} playsInline muted aria-label="Fotocamera" />
      {camera === 'on' && <span key={flash} className="codici__frame" aria-hidden="true" />}
      {camera === 'starting' && <p>Accendo la fotocamera…</p>}
      {(camera === 'denied' || camera === 'error') && (
        <div className="codici__off" role="alert">
          <p>{camera === 'denied' ? 'Serve il permesso di usare la fotocamera. Tocca «Riprova» e scegli Consenti.' : 'La fotocamera non si accende. Riprova, oppure scrivi il codice.'}</p>
          <button type="button" className="btn btn--soft pressable" onClick={() => setAttempt((n) => n + 1)}>
            Riprova
          </button>
        </div>
      )}
    </div>
  )
}
