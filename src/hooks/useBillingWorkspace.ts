import { useCallback, useEffect, useState } from 'react'
import { fetchBillingWorkspace } from '../lib/api/billing'
import { formatAppError } from '../lib/errors'
import type { BillingWorkspace } from '../lib/billing'
import { useAuth } from './useAuth'
export function useBillingWorkspace(id?: string) {
 const { user } = useAuth()
 const [rows, setRows] = useState<BillingWorkspace[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState(''), [attempt, setAttempt] = useState(0)
 const [settled, setSettled] = useState(false)
 const [source, setSource] = useState({ id, userId: user?.id })
 if (source.id !== id || source.userId !== user?.id) {
   setSource({ id, userId: user?.id })
   setRows([])
   setError('')
   setLoading(true)
   setSettled(false)
 }
 const reload = useCallback(() => {
   setLoading(true)
   setError('')
   setAttempt(n => n + 1)
 }, [])
 useEffect(() => {
 let active = true
 void fetchBillingWorkspace(id).then(data => { if (!Array.isArray(data)) throw new Error('Payment records could not be loaded. Please retry.'); if (active) setRows(data) }).catch(err => { if (active) setError(formatAppError(err)) }).finally(() => { if (active) { setLoading(false); setSettled(true) } })
 return () => { active = false }
 }, [id, attempt, user?.id])
 return { rows, row: rows[0], loading, initialLoading: !settled, error, reload }
}
