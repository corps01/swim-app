import { useCallback, useEffect, useState } from 'react'
import { isUnsent, listNotes, subscribeOutbox, type OutboxNote } from '../lib/progressOutbox'
import { useAuth } from './useAuth'

/** Progress notes on this device for the signed-in instructor. Never another account's. */
export function useProgressQueue() {
  const { user } = useAuth()
  const ownerId = user?.role === 'instructor' ? user.id : null
  const [result, setResult] = useState<{ ownerId: string; notes?: OutboxNote[]; failed?: boolean }>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!ownerId) return
    let latest = 0
    const load = () => {
      const run = ++latest
      listNotes(ownerId).then(notes => { if (run === latest) setResult({ ownerId, notes }) }, () => { if (run === latest) setResult({ ownerId, failed: true }) })
    }
    load()
    const stop = subscribeOutbox(load)
    return () => { latest = -1; stop() }
  }, [ownerId, attempt])

  const current = result?.ownerId === ownerId ? result : undefined
  const notes = current?.notes ?? []
  return { ownerId, notes, unsent: notes.filter(isUnsent), loading: Boolean(ownerId) && !current, failed: Boolean(current?.failed), reload: useCallback(() => setAttempt(value => value + 1), []) }
}
