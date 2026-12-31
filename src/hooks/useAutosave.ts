import { useRef, useState } from 'react'
import { formatAppError } from '../lib/errors'

/** Switches that save themselves: shown at once, sent one at a time, and put back if the server refuses. */
export function useAutosave<T>(loaded: T | undefined) {
  const [value, setValue] = useState<T>(), [message, setMessage] = useState(''), [error, setError] = useState('')
  const shown = useRef<T>(undefined), confirmed = useRef<T>(undefined), tail = useRef(Promise.resolve()), waiting = useRef(0)
  /** `save` gets the last value the server confirmed and returns the new one. */
  function change(next: (current: T) => T, save: (confirmed: T) => Promise<T>, done: string) {
    const start = shown.current ?? loaded
    if (start === undefined) return
    confirmed.current ??= loaded
    shown.current = next(start)
    setValue(shown.current); setError(''); setMessage('Saving…')
    waiting.current++
    tail.current = tail.current.then(async () => {
      let result = done
      try { confirmed.current = await save(confirmed.current as T) } catch (cause) { result = ''; setError(formatAppError(cause)) }
      if (--waiting.current) return
      shown.current = confirmed.current
      setValue(confirmed.current); setMessage(result)
    })
  }
  /** Use a value saved some other way, such as by a form on the same screen. */
  function accept(next: T) { confirmed.current = next; shown.current = next; setValue(next); setError('') }
  return { value: value ?? loaded, message, error, change, accept }
}
