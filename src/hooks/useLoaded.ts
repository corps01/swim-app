import { useCallback, useEffect, useRef, useState } from 'react'

/** Loads one server value for `key`. The last value stays on screen while the same key reloads; null waits. */
export function useLoaded<T>(key: string | null, load: () => Promise<T>, onFocus = false) {
  const [result, setResult] = useState<{ key: string; attempt: number; data?: T; error?: unknown }>()
  const [attempt, setAttempt] = useState(0)
  const latest = useRef(load)
  useEffect(() => { latest.current = load })
  useEffect(() => {
    if (key === null) return
    let active = true
    latest.current().then(data => { if (active) setResult({ key, attempt, data }) },
      (error: unknown) => { if (active) setResult(old => ({ key, attempt, data: old?.key === key ? old.data : undefined, error })) })
    return () => { active = false }
  }, [key, attempt])
  const reload = useCallback(() => setAttempt(value => value + 1), [])
  useEffect(() => {
    if (!onFocus) return
    const revisit = () => { if (document.visibilityState === 'visible') reload() }
    document.addEventListener('visibilitychange', revisit)
    return () => document.removeEventListener('visibilitychange', revisit)
  }, [onFocus, reload])
  const current = result?.key === key ? result : undefined
  return { data: current?.data, error: current?.error, loading: key !== null && current?.attempt !== attempt, reload }
}
