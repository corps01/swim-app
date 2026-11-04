import { useCallback, useEffect, useMemo, useState } from 'react'
import { wavePhaseFor } from '../../components/graphics/DriftWaves'
import { ClassContextBanner, ClassDetailRows } from '../../components/home/ClassContextBanner'
import {
  AlertMessage,
  EmptyState,
  MaterialIcon,
  PageTopBar,
} from '../../components/ui'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { fetchClassBudsDay } from '../../lib/api/forms'
import {
  fetchSessionDeckClass,
  fetchSessionDeckSwimmers,
  type SessionDeckClassMeta,
  type SessionDeckSwimmer,
} from '../../lib/api/sessionDeck'
import {
  classDetailOrigin,
  instructorClassDetailPath,
  instructorSessionPath,
  parseClassDetailTab,
} from '../../lib/appNavigation'
import { accentForClass } from '../../lib/classAccent'
import { formatAppError } from '../../lib/errors'
import { formatClassCodeDisplay } from '../../lib/instructorInvite'
import { formatCalendarDateKey, isCalendarDateKey } from '../../lib/timeZone/calendar'
import type { ClassBudsDay } from '../../types/questionnaire'
import { ClassDetailFormsPanel } from './classDetail/ClassDetailFormsPanel'
import { ClassDetailRosterPanel } from './classDetail/ClassDetailRosterPanel'
import { ClassDetailSchedulePanel } from './classDetail/ClassDetailSchedulePanel'
import { ClassDetailSharePanel } from './classDetail/ClassDetailSharePanel'
import { ClassDetailTabBar } from './classDetail/ClassDetailTabBar'
import type { ClassDetailTab } from './classDetail/types'

interface ClassDetailProps {
  classId: string
  onBack: () => void
  onNavigate: (path: string) => void
}

export function ClassDetail({ classId, onBack, onNavigate }: ClassDetailProps) {
  const { user } = useAuth()
  const { search, replace } = useAppPath()
  const [meta, setMeta] = useState<SessionDeckClassMeta | null>(null)
  const [swimmers, setSwimmers] = useState<SessionDeckSwimmer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [buds, setBuds] = useState<ClassBudsDay | null>(null)
  const [budsLoading, setBudsLoading] = useState(false)
  const [budsError, setBudsError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const activeTab = parseClassDetailTab(search)
  const dateParam = new URLSearchParams(search).get('date')?.trim() ?? ''
  const origin = classDetailOrigin(search)
  const timeZone = meta?.timezone ?? null
  const dateKey = useMemo(() => {
    if (isCalendarDateKey(dateParam)) return dateParam
    return timeZone ? formatCalendarDateKey(new Date(), timeZone) : null
  }, [dateParam, timeZone])

  const reloadSwimmers = useCallback(async () => {
    const roster = await fetchSessionDeckSwimmers(classId)
    setSwimmers(roster)
  }, [classId])

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const [classRow, roster] = await Promise.all([
          fetchSessionDeckClass(classId),
          fetchSessionDeckSwimmers(classId),
        ])
        if (cancelled) return
        setMeta(classRow)
        setSwimmers(roster)
      } catch (err) {
        if (!cancelled) setError(formatAppError(err))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [classId])

  const childIdsKey = swimmers.map((swimmer) => swimmer.childId).join(',')

  useEffect(() => {
    if (!timeZone || !dateKey || activeTab !== 'forms') return
    const childIds = childIdsKey ? childIdsKey.split(',') : []
    let cancelled = false
    setBudsLoading(true)
    setBudsError(null)
    void fetchClassBudsDay({ classId, childIds, dateKey, timeZone })
      .then((next) => {
        if (!cancelled) setBuds(next)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setBuds(null)
          setBudsError(formatAppError(err))
        }
      })
      .finally(() => {
        if (!cancelled) setBudsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [classId, childIdsKey, dateKey, timeZone, activeTab])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  const accent = accentForClass(classId)
  const selfPath = instructorClassDetailPath(classId, {
    date: dateKey ?? undefined,
    from: origin === 'today' ? undefined : origin,
    tab: activeTab,
  })
  const backLabel =
    origin === 'classes' ? 'Classes' : origin === 'swimmers' ? 'Swimmers' : origin === 'deck' ? 'Deck' : 'Today'

  function selectTab(tab: ClassDetailTab) {
    replace(
      instructorClassDetailPath(classId, {
        date: dateKey ?? undefined,
        from: origin === 'today' ? undefined : origin,
        tab,
      }),
    )
  }

  function openDeck() {
    onNavigate(
      `${instructorSessionPath(classId, dateKey ?? undefined)}${dateKey ? '&' : '?'}from=${encodeURIComponent(selfPath)}`,
    )
  }

  return (
    <InstructorShell
      activeTab="classes"
      onNavigate={onNavigate}
      instructorName={user?.fullName ?? 'Coach'}
      wideContent
    >
      <div className="flex flex-col px-margin-screen">
        <PageTopBar
          backLabel={backLabel}
          onBack={onBack}
          action={
            <button
              type="button"
              disabled={!meta}
              onClick={openDeck}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-cyan-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-800 disabled:opacity-50"
            >
              <MaterialIcon name="fact_check" size={18} />
              Open deck
            </button>
          }
        />
        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">Loading class…</p>
        ) : error ? (
          <AlertMessage>{error}</AlertMessage>
        ) : !meta ? (
          <EmptyState title="Class not found" description="It may have been deleted, or it belongs to another coach." />
        ) : (
          <div className="flex flex-col gap-4 pb-10">
            <ClassContextBanner
              accent={accent}
              title={meta.name}
              subtitle={meta.scheduleDetails?.trim() || 'Schedule not set'}
              wavePhase={wavePhaseFor(classId)}
              aside={
                <div className="rounded-lg border border-white/25 bg-white/15 px-3 py-2 text-center backdrop-blur-sm">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-white/90">
                    Class code
                  </span>
                  <span className="font-mono text-headline-sm font-extrabold tracking-[0.15em] text-white">
                    {formatClassCodeDisplay(meta.classCode)}
                  </span>
                </div>
              }
            >
              <ClassDetailRows accent={accent} location={meta.location?.trim() || 'Location not set'} price={meta.price} currency={meta.currency} paymentTermsNotes={meta.paymentTermsNotes} />
            </ClassContextBanner>

            <ClassDetailTabBar active={activeTab} onSelect={selectTab} />

            <div role="tabpanel" aria-label={activeTab}>
              {activeTab === 'roster' ? (
                <ClassDetailRosterPanel
                  classId={classId}
                  classCode={meta.classCode}
                  maxCapacity={meta.maxCapacity}
                  selfPath={selfPath}
                  onNavigate={onNavigate}
                  onToast={setToast}
                  onRosterChanged={() => void reloadSwimmers()}
                />
              ) : null}
              {activeTab === 'schedule' ? (
                <ClassDetailSchedulePanel
                  classId={classId}
                  scheduleDetails={meta.scheduleDetails}
                  location={meta.location}
                  slotIntervalMinutes={meta.slotIntervalMinutes}
                  origin={origin}
                  onNavigate={onNavigate}
                />
              ) : null}
              {activeTab === 'forms' ? (
                <ClassDetailFormsPanel
                  classId={classId}
                  swimmers={swimmers}
                  timeZone={meta.timezone}
                  dateKey={dateKey}
                  buds={buds}
                  budsLoading={budsLoading}
                  budsError={budsError}
                  selfPath={selfPath}
                  onNavigate={onNavigate}
                  onDateChange={(nextDate) => {
                    if (!isCalendarDateKey(nextDate)) return
                    replace(
                      instructorClassDetailPath(classId, {
                        date: nextDate,
                        from: origin === 'today' ? undefined : origin,
                        tab: 'forms',
                      }),
                    )
                  }}
                />
              ) : null}
              {activeTab === 'share' ? <ClassDetailSharePanel classCode={meta.classCode} onToast={setToast} /> : null}
            </div>
          </div>
        )}
      </div>

      {toast ? (
        <div
          className="pointer-events-none fixed bottom-24 left-1/2 z-50 md:bottom-8 -translate-x-1/2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-lg"
          role="status"
        >
          {toast}
        </div>
      ) : null}
    </InstructorShell>
  )
}
