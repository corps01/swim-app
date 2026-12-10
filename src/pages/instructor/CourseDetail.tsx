import { useCallback, useEffect, useMemo, useState } from 'react'
import { wavePhaseFor } from '../../components/graphics/DriftWaves'
import { CourseContextBanner, CourseDetailRows } from '../../components/home/CourseContextBanner'
import {
  AlertMessage,
  EmptyState,
  MaterialIcon, MoreActions,
} from '../../components/ui'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { fetchCourseBudsDay } from '../../lib/api/forms'
import {
  fetchSessionDeckCourse,
  fetchSessionDeckSwimmers,
  type SessionDeckCourseMeta,
  type SessionDeckSwimmer,
} from '../../lib/api/sessionDeck'
import {
  courseDetailOrigin,
  instructorCourseDetailPath,
  instructorCourseWaitlistPath,
  instructorEditCoursePath,
  instructorSessionPath,
  parseCourseDetailTab,
} from '../../lib/appNavigation'
import { accentForCourse } from '../../lib/courseAccent'
import { formatAppError } from '../../lib/errors'
import { formatCourseCodeDisplay } from '../../lib/instructorInvite'
import { formatCalendarDateKey, isCalendarDateKey } from '../../lib/timeZone/calendar'
import type { CourseBudsDay } from '../../types/questionnaire'
import { CourseDetailFormsPanel } from './courseDetail/CourseDetailFormsPanel'
import { CourseDetailRosterPanel } from './courseDetail/CourseDetailRosterPanel'
import { CourseDetailSchedulePanel } from './courseDetail/CourseDetailSchedulePanel'
import { CourseDetailSharePanel } from './courseDetail/CourseDetailSharePanel'
import { CourseDetailTabBar } from './courseDetail/CourseDetailTabBar'
import type { CourseDetailTab } from './courseDetail/types'

interface CourseDetailProps {
  courseId: string
  onBack: () => void
  onNavigate: (path: string) => void
}

export function CourseDetail({ courseId, onBack, onNavigate }: CourseDetailProps) {
  const { user } = useAuth()
  const { search, replace } = useAppPath()
  const [meta, setMeta] = useState<SessionDeckCourseMeta | null>(null)
  const [swimmers, setSwimmers] = useState<SessionDeckSwimmer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [buds, setBuds] = useState<CourseBudsDay | null>(null)
  const [budsLoading, setBudsLoading] = useState(false)
  const [budsError, setBudsError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const activeTab = parseCourseDetailTab(search)
  const dateParam = new URLSearchParams(search).get('date')?.trim() ?? ''
  const origin = courseDetailOrigin(search)
  const timeZone = meta?.timezone ?? null
  const dateKey = useMemo(() => {
    if (isCalendarDateKey(dateParam)) return dateParam
    return timeZone ? formatCalendarDateKey(new Date(), timeZone) : null
  }, [dateParam, timeZone])

  const reloadSwimmers = useCallback(async () => {
    const roster = await fetchSessionDeckSwimmers(courseId)
    setSwimmers(roster)
  }, [courseId])

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const [courseRow, roster] = await Promise.all([
          fetchSessionDeckCourse(courseId),
          fetchSessionDeckSwimmers(courseId),
        ])
        if (cancelled) return
        setMeta(courseRow)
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
  }, [courseId])

  const childIdsKey = swimmers.map((swimmer) => swimmer.childId).join(',')

  useEffect(() => {
    if (!timeZone || !dateKey || activeTab !== 'forms') return
    const childIds = childIdsKey ? childIdsKey.split(',') : []
    let cancelled = false
    setBudsLoading(true)
    setBudsError(null)
    void fetchCourseBudsDay({ courseId, childIds, dateKey, timeZone })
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
  }, [courseId, childIdsKey, dateKey, timeZone, activeTab])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  const accent = accentForCourse(courseId)
  const selfPath = instructorCourseDetailPath(courseId, {
    date: dateKey ?? undefined,
    from: origin === 'today' ? undefined : origin,
    returnTo: new URLSearchParams(search).get('returnTo') ?? undefined,
    tab: activeTab,
  })
  function selectTab(tab: CourseDetailTab) {
    replace(
      instructorCourseDetailPath(courseId, {
        date: dateKey ?? undefined,
        from: origin === 'today' ? undefined : origin,
        returnTo: new URLSearchParams(search).get('returnTo') ?? undefined,
        tab,
      }),
    )
  }

  function openDeck() {
    onNavigate(
      `${instructorSessionPath(courseId, dateKey ?? undefined)}${dateKey ? '&' : '?'}from=${encodeURIComponent(selfPath)}`,
    )
  }

  function openEditCourse() {
    const from = origin === 'today' || origin === 'swimmers' ? origin : 'courses'
    onNavigate(instructorEditCoursePath(courseId, { date: dateKey ?? undefined, from }))
  }

  return (
    <InstructorShell
      activeTab="courses"
      onNavigate={onNavigate}
      instructorName={user?.fullName ?? 'Instructor'}
      wideContent
      screenTitle={activeTab === 'forms' ? 'Course forms' : activeTab === 'schedule' ? 'Course schedule' : 'Course details'}
      onBack={onBack}
    >
      <div className="flex flex-col px-margin-screen">
        <div className="flex flex-wrap justify-end gap-2 py-2">
          <button
            type="button"
            disabled={!meta}
            onClick={openDeck}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-cyan-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-800 disabled:opacity-50"
          >
            <MaterialIcon name="fact_check" size={18} />
            Open roster
          </button>
          <MoreActions label="More Course actions" items={[{ label: 'Edit course', icon: 'edit', onSelect: openEditCourse, disabled: !meta },{label:'Course waitlist',icon:'hourglass_empty',onSelect:()=>onNavigate(instructorCourseWaitlistPath(courseId)),disabled:!meta}]}/>
        </div>
        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">Loading course…</p>
        ) : error ? (
          <AlertMessage>{error}</AlertMessage>
        ) : !meta ? (
          <EmptyState title="Course not found" description="It may have been deleted, or it belongs to another instructor." />
        ) : (
          <div className="flex flex-col gap-4 pb-10">
            <CourseContextBanner
              accent={accent}
              title={meta.name}
              subtitle={meta.scheduleDetails?.trim() || 'Schedule not set'}
              wavePhase={wavePhaseFor(courseId)}
              aside={
                <div className="rounded-lg border border-white/25 bg-white/15 px-3 py-2 text-center backdrop-blur-sm">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-white/90">
                    Course code
                  </span>
                  <span className="font-mono text-headline-sm font-extrabold tracking-[0.15em] text-white">
                    {formatCourseCodeDisplay(meta.courseCode)}
                  </span>
                </div>
              }
            >
              <CourseDetailRows accent={accent} location={meta.location?.trim() || 'Location not set'} price={meta.price} currency={meta.currency} paymentTermsNotes={meta.paymentTermsNotes} />
            </CourseContextBanner>

            <CourseDetailTabBar active={activeTab} onSelect={selectTab} />

            <div role="tabpanel" aria-label={activeTab}>
              {activeTab === 'roster' ? (
                <CourseDetailRosterPanel
                  courseId={courseId}
                  courseCode={meta.courseCode}
                  maxCapacity={meta.maxCapacity}
                  selfPath={selfPath}
                  onNavigate={onNavigate}
                  onToast={setToast}
                  onRosterChanged={() => void reloadSwimmers()}
                />
              ) : null}
              {activeTab === 'schedule' ? (
                <CourseDetailSchedulePanel
                  courseId={courseId}
                  scheduleDetails={meta.scheduleDetails}
                  location={meta.location}
                  slotIntervalMinutes={meta.slotIntervalMinutes}
                  origin={origin}
                  onNavigate={onNavigate}
                />
              ) : null}
              {activeTab === 'forms' ? (
                <CourseDetailFormsPanel
                  courseId={courseId}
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
                      instructorCourseDetailPath(courseId, {
                        date: nextDate,
                        from: origin === 'today' ? undefined : origin,
        returnTo: new URLSearchParams(search).get('returnTo') ?? undefined,
                        tab: 'forms',
                      }),
                    )
                  }}
                />
              ) : null}
              {activeTab === 'share' ? <CourseDetailSharePanel courseCode={meta.courseCode} onToast={setToast} /> : null}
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
