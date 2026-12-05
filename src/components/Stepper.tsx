import type { ReactNode } from 'react'

type Props = {
  label: ReactNode
  value: number
  min: number
  max: number
  onChange: (v: number) => void
  /** Testo al posto del numero (es. «—» quando è 0). */
  display?: string
  name: string
}

export function Stepper({ label, value, min, max, onChange, display, name }: Props) {
  return (
    <div className="stepper">
      <span>{label}</span>
      <span className="stepper__controls">
        <button type="button" className="pressable" aria-label={`Meno ${name}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
          −
        </button>
        <span className="stepper__value" aria-live="polite">
          {display ?? value}
        </span>
        <button type="button" className="pressable" aria-label={`Più ${name}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
          +
        </button>
      </span>
    </div>
  )
}
