import { useId } from 'react'
import { Field } from './Field'

export function FileInput({ label, accept, disabled, onChange }: {
  label: string
  accept: string
  disabled?: boolean
  onChange: (file: File | undefined) => void
}) {
  const id = useId()
  return <Field id={id} label={label}>
    <input id={id} type="file" accept={accept} disabled={disabled}
      className="min-h-11 w-full min-w-0 rounded-lg border border-control-border bg-surface text-sm text-on-surface file:mr-2 file:min-h-11 file:border-0 file:bg-surface-container file:px-3 file:font-semibold file:text-action disabled:opacity-60"
      onChange={event => {
        onChange(event.currentTarget.files?.[0])
        event.currentTarget.value = ''
      }} />
  </Field>
}
