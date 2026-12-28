import { scheduleRequest } from '../lib/scheduleRequest'
import { useCallback, useEffect, useRef, useState } from 'react'
import { formatAppError } from '../lib/errors'

/** Keep an account's rows out of the next account's render, including late responses. */
export function useAccountList<T>(accountId: string | undefined, fetchRows: (id: string) => Promise<T[]>) {
  const [result, setResult] = useState<{ owner: string; rows: T[]; error: string | null }>()
  const [refreshing, setRefreshing] = useState(false)
  const generation = useRef(0)
  const loadedAt = useRef(0)
  const load = useCallback(async (background = false) => {
    if (!accountId) return
    const request = ++generation.current
    try {
      const rows = await fetchRows(accountId)
      if (request === generation.current) {
        loadedAt.current = Date.now()
        setResult({ owner: accountId, rows, error: null })
      }
    } catch (err) {
      // A failed background check keeps the rows already on screen.
      if (request === generation.current && !background) setResult({ owner: accountId, rows: [], error: formatAppError(err) })
    } finally {
      if (request === generation.current) setRefreshing(false)
    }
  }, [accountId, fetchRows])

  useEffect(() => {
    const cancel = scheduleRequest(() => load())
    const invalidate = () => { generation.current++ }
    // Installed apps stay open for days, so returning to one must not show yesterday.
    const revisit = () => {
      if (document.visibilityState === 'visible' && loadedAt.current && Date.now() - loadedAt.current > 60_000) void load(true)
    }
    document.addEventListener('visibilitychange', revisit)
    return () => { document.removeEventListener('visibilitychange', revisit); cancel(); invalidate() }
  }, [load])

  const refresh = useCallback(async () => {
    if (!accountId) return
    setRefreshing(true)
    await load()
  }, [accountId, load])
  const current = result?.owner === accountId ? result : undefined
  const [empty] = useState<T[]>([])
  return { rows: current?.rows ?? empty, loading: Boolean(accountId && (!current || refreshing)), error: current?.error ?? null, refresh }
}
