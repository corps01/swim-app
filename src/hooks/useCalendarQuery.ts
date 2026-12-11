import { useEffect, useState } from 'react'
import { formatAppError } from '../lib/errors'

type Entry<T> = { data: T; error?: never } | { data?: never; error: string }

export function useCalendarQuery<T>(key: string, fetchData: () => Promise<T>) {
  const [cache, setCache] = useState(() => ({
    entries: new Map<string, Entry<T>>(),
    lastData: undefined as T | undefined,
    revision: 0,
  }))
  const entry = cache.entries.get(key)
  const { revision } = cache

  useEffect(() => {
    if (!key || entry) return
    let active = true

    function store(result: Entry<T>) {
      if (!active) return
      setCache(previous => {
        const entries = new Map(previous.entries).set(key, result)
        if (entries.size > 24) {
          const oldest = entries.keys().next()
          if (!oldest.done) entries.delete(oldest.value)
        }
        return { ...previous, entries, lastData: result.data ?? previous.lastData }
      })
    }

    void fetchData().then(data => store({ data }), error => store({ error: formatAppError(error) }))
    return () => { active = false }
    // Retry can bump the revision even when the current request has no cache entry yet.
  }, [key, fetchData, entry, revision])

  function invalidate(matches: (candidate: string) => boolean) {
    setCache(previous => {
      const entries = new Map(previous.entries)
      for (const candidate of entries.keys()) {
        if (matches(candidate)) entries.delete(candidate)
      }
      return { ...previous, entries, revision: previous.revision + Number(matches(key)) }
    })
  }

  return { data: entry?.data, lastData: cache.lastData, error: entry?.error, loading: !entry, invalidate }
}
