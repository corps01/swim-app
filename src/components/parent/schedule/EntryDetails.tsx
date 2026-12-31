import { useEffect } from 'react'
import { useLoaded } from '../../../hooks/useLoaded'
import { fetchSessionAccess, type SessionKey } from '../../../lib/api/schedule'
import { scheduleError } from '../../../lib/familySchedule'
import { instantLabel } from '../../../lib/scheduleText'
import { AlertMessage, SectionCard } from '../../ui'
import { ActionButton } from '../../ui/ActionButton'
import { SkeletonLine } from '../../ui/LoadingSkeleton'

/** Gate code and entry steps. Held in memory only, and asked for again whenever the screen returns or the window opens or closes. */
export function EntryDetails({ session, childId, timezone }: { session: SessionKey; childId: string; timezone: string }) {
  const { data, error, loading, reload } = useLoaded([session.classId, session.baseDate, session.baseStart, childId].join(), () => fetchSessionAccess(session, childId), true)
  const boundary = data?.status === 'locked' ? data.opens_at : data?.status === 'open' ? data.closes_at : null
  useEffect(() => {
    if (!boundary) return
    // Browsers cannot wait longer than about 24 days in one timer.
    const timer = window.setTimeout(reload, Math.min(Math.max(1000, new Date(boundary).getTime() - Date.now() + 1000), 2 ** 31 - 1))
    return () => window.clearTimeout(timer)
  }, [boundary, reload])
  if (!error && (data?.status === 'none' || data?.status === 'unavailable')) return null
  return <SectionCard title="Entry details" icon="key">
    <div className="grid gap-2 text-sm" aria-live="polite">
      {error ? <div className="grid justify-items-start gap-2"><AlertMessage>Entry details need a connection. {scheduleError(error)}</AlertMessage>
        <ActionButton variant="secondary" size="sm" disabled={loading} onClick={reload}>Try again</ActionButton></div>
        : !data ? <SkeletonLine label="Checking entry details" />
          : data.status === 'locked' ? <p>Available from <strong>{instantLabel(data.opens_at, timezone)}</strong>.</p>
            : data.status === 'open' ? <>
              {data.gate_code && <p>Gate code <strong className="ml-1 font-mono text-lg">{data.gate_code}</strong></p>}
              {data.entry_instructions && <p className="whitespace-pre-line break-words">{data.entry_instructions}</p>}
              <p className="text-on-surface-variant">Available until {instantLabel(data.closes_at, timezone)}.</p>
            </> : <p>Entry details closed when the Session ended.</p>}
    </div>
  </SectionCard>
}
