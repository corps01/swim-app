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
  const [loading, setLoading] = useState(Boolean(userId))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const [owner, setOwner] = useState(userId)
  if (owner !== userId) {
    setOwner(userId)
    setPreferences(null)
    setLoading(Boolean(userId))
    setError(null)
    setSaved(false)
  }
  useEffect(() => {
    if (!userId) return
    let cancelled = false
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
