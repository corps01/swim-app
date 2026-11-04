import { useCallback, useEffect, useState } from 'react'
import {
  fetchNotificationPreferences,
  saveNotificationPreferences,
} from '../lib/api/notificationPreferences'
import { formatAppError } from '../lib/errors'
import {
  defaultNotificationPreferences,
  type NotificationPreferences,
} from '../types/settings'
import type { PaymentMethod } from '../types/database'

interface NotificationPreferencesWithPaymentMethods extends NotificationPreferences {
  paymentMethods: PaymentMethod[]
}

export function useNotificationPreferences(userId: string | undefined) {
  const [preferences, setPreferences] = useState<NotificationPreferencesWithPaymentMethods | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!userId) {
      setPreferences(null)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    setSaved(false)
    void fetchNotificationPreferences(userId)
      .then((next) => {
        if (!cancelled) setPreferences({ ...next, paymentMethods: [] })
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setPreferences({ ...defaultNotificationPreferences(userId), paymentMethods: [] })
          setError(formatAppError(err))
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  const update = useCallback((patch: Partial<Omit<NotificationPreferencesWithPaymentMethods, 'userId'>>) => {
    setSaved(false)
    setPreferences((current) => (current ? { ...current, ...patch } : current))
  }, [])

  const save = useCallback(async () => {
    if (!preferences || saving) return
    setSaving(true)
    setError(null)
    try {
      const next = await saveNotificationPreferences(preferences)
      setPreferences({ ...next, paymentMethods: preferences.paymentMethods })
      setSaved(true)
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setSaving(false)
    }
  }, [preferences, saving])

  return { preferences, loading, saving, error, saved, update, save }
}
