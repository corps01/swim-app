import { useCallback, useEffect, useRef, useState } from 'react'
import { formatAppError } from '../lib/errors'

interface Result<T> {
  data?: T
  error?: string
}

/** Cache completed and pending requests for the lifetime of the current workspace. */
export function useWorkspaceQuery<T>(key: string | null, fetchData: () => Promise<T>, enabled = true) {
  const [results, setResults] = useState(() => new Map<string, Result<T>>())
  const pending = useRef(new Map<string, Promise<void>>())
  const result = key === null ? undefined : results.get(key)

  const refresh = useCallback(async () => {
    if (key === null) return
    const existing = pending.current.get(key)
    if (existing) return existing

    const store = (next: Result<T>) => {
      setResults(previous => new Map(previous).set(key, {
        data: next.data ?? previous.get(key)?.data,
        error: next.error,
      }))
    }
    const request = fetchData()
      .then(data => store({ data }), (error: unknown) => store({ error: formatAppError(error) }))
      .finally(() => pending.current.delete(key))
    pending.current.set(key, request)
    return request
  }, [key, fetchData])

  useEffect(() => {
    if (enabled && !result) void refresh()
  }, [enabled, result, refresh])

  return { data: result?.data, error: result?.error ?? null, loading: key !== null && !result, refresh }
}
