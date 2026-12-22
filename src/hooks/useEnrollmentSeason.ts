import { useEffect, useState } from 'react'
import { fetchEnrollmentSeason, type EnrollmentSeason, type SeasonRequest } from '../lib/api/enrollmentSeason'

export function useEnrollmentSeason(request: SeasonRequest | null, refresh: number) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{key: string; season: EnrollmentSeason | null; failed: boolean}>()
  // Ignore results for the previous course or time even before its effect cleans up.
  const payload = request && JSON.stringify(request)
  const key = JSON.stringify([payload, refresh, attempt])
  useEffect(() => {
    if (!payload) return
    let active = true
    void fetchEnrollmentSeason(JSON.parse(payload)).then(season => {
      if (active) setResult({key, season, failed: false})
    }).catch(() => {
      if (active) setResult({key, season: null, failed: true})
    })
    return () => { active = false }
  }, [payload, key])
  const current = result?.key === key ? result : undefined
  const assigned = Boolean(request?.start)
  const failed = Boolean(current && (current.failed || (assigned && !current.season)))
  return {
    assigned, failed, season: current?.season, ready: Boolean(current && !failed),
    retry: () => setAttempt(value => value + 1),
  }
}
