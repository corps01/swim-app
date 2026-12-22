import { useState } from 'react'

type Props = {
  id: string
  value: number
  onChange: (value: number) => void
  className: string
  required?: boolean
}

/** Keeps decimal text intact while editing, then normalizes it on blur. */
export function DecimalValueInput({ id, value, onChange, className, required = false }: Props) {
  const [text, setText] = useState(String(value))

  return <input
    id={id}
    type="text"
    inputMode="decimal"
    required={required}
    value={text}
    onChange={event => {
      const next = event.target.value
      setText(next)
      onChange(next.trim() === '' ? Number.NaN : Number(next))
    }}
    onBlur={() => {
      const parsed = Number(text)
      if (text.trim() !== '' && Number.isFinite(parsed)) {
        const normalized = parsed.toFixed(2)
        setText(normalized)
        onChange(parsed)
      }
    }}
    className={className}
  />
}
