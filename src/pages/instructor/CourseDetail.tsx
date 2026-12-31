import { useMinuteClock } from '../../hooks/useMinuteClock'
import { useCallback, useEffect, useState } from 'react'
import { CoursePaymentScheduleSummary } from '../../components/home/CourseContextBanner'
import {
  AlertMessage,
  Popup,
  EmptyState,
  MaterialIcon,
} from '../../components/ui'
import { ActionButton } from '../../components/ui/ActionButton'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { useWorkspaceQuery } from '../../hooks/useWorkspaceQuery'
import { SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { fetchCourseBudsDay, fetchFormTemplateSummaries } from '../../lib/api/forms'
import { fetchCourseSeasonRanges, type CourseSeasonRange } from '../../lib/api/courseSchedule'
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
import { money } from '../../lib/billing'
import { courseTermStatus, formatSeasonRangeLabel, tidyScheduleDays } from '../../lib/courseSchedule'
import { formatAppError } from '../../lib/errors'
import { formatCalendarDateKey, isCalendarDateKey } from '../../lib/timeZone/calendar'
import type { CourseBudsDay, FormTemplateSummary } from '../../types/questionnaire'
import { fetchInstructorCourse, type CourseStatus } from '../../lib/api/courses'
import { directionsUrl } from '../../lib/directions'
import { CourseDetailFormsPanel, type CheckInStudent } from './courseDetail/CourseDetailFormsPanel'
import { CourseDetailRosterPanel } from './courseDetail/CourseDetailRosterPanel'
import { CourseDetailSchedulePanel } from './courseDetail/CourseDetailSchedulePanel'
import { CourseDetailSharePanel } from './courseDetail/CourseDetailSharePanel'
import { CourseDetailTabBar } from './courseDetail/CourseDetailTabBar'
import { fetchInstructorSessions } from '../../lib/api/schedule'
import type { CourseDetailTab } from './courseDetail/types'

const EMPTY_ROSTER: SessionDeckSwimmer[] = []
const EMPTY_TEMPLATES: FormTemplateSummary[] = []

interface CourseDetailProps {
  courseId: string
  onBack: () => void
  onNavigate: (path: string) => void
}

export function CourseDetail({ courseId, onBack, onNavigate }: CourseDetailProps) {
  const { user } = useAuth()
  const { search, replace } = useAppPath()
  const [meta, setMeta] = useState<SessionDeckCourseMeta | null>(null)
  const [status, setStatus] = useState<CourseStatus | null>(null)
  const [formsVersion, setFormsVersion] = useState(0)
  const [season, setSeason] = useState<CourseSeasonRange | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [buds, setBuds] = useState<CourseBudsDay | null>(null)
  /** Students booked on the chosen date, one-time guests included. Null when the course has no Session that day. */
  const [booked, setBooked] = useState<CheckInStudent[] | null>(null)
  const [budsResultKey, setBudsResultKey] = useState<string | null>(null)
  const [budsError, setBudsError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const activeTab = parseCourseDetailTab(search)
  const rosterKey = user ? JSON.stringify([user.id, courseId]) : null
  const fetchRoster = useCallback(() => fetchSessionDeckSwimmers(courseId), [courseId])
  const roster = useWorkspaceQuery(rosterKey, fetchRoster)
  const swimmers = roster.data ?? EMPTY_ROSTER
  const templates = useWorkspaceQuery(user?.id ?? null, fetchFormTemplateSummaries, activeTab === 'forms')
  const now = useMinuteClock()
  const dateParam = new URLSearchParams(search).get('date')?.trim() ?? ''
  const origin = courseDetailOrigin(search)
  const timeZone = meta?.timezone ?? null
  const dateKey = isCalendarDateKey(dateParam) ? dateParam : timeZone ? formatCalendarDateKey(now, timeZone) : null

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const courseRow = await fetchSessionDeckCourse(courseId)
        if (cancelled) return
        setMeta(courseRow)
        setSeason(null)
        void fetchInstructorCourse(courseId)
          .then((row) => {
            if (!cancelled) setStatus(row?.status ?? null)
          })
          .catch(() => {
            if (!cancelled) setStatus(null)
          })
        void fetchCourseSeasonRanges([courseId])
          .then((ranges) => {
            if (!cancelled) setSeason(ranges.get(courseId) ?? null)
          })
          .catch(() => {
            if (!cancelled) setSeason(null)
          })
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

  const budsKey = rosterKey && timeZone && dateKey ? JSON.stringify([rosterKey, dateKey, timeZone, formsVersion]) : null

  useEffect(() => {
    if (!budsKey || !timeZone || !dateKey || activeTab !== 'forms') return
    let cancelled = false
    async function load(day: string, zone: string) {
      const sessions = (await fetchInstructorSessions(day, day, courseId)).filter((session) => !session.cancelled)
      const students = new Map(sessions.flatMap((session) => session.students.map((student) =>
        [student.id, { childId: student.id, firstName: student.first_name, lastName: student.last_name }] as const)))
      return {
        students: sessions.length ? [...students.values()] : null,
        day: await fetchCourseBudsDay({ courseId, childIds: [...students.keys()], dateKey: day, timeZone: zone }),
      }
    }
    void load(dateKey, timeZone)
      .then((next) => {
        if (!cancelled) {
          setBooked(next.students)
          setBuds(next.day)
          setBudsError(null)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setBuds(null)
          setBudsError(formatAppError(err))
        }
      })
      .finally(() => {
        if (!cancelled) setBudsResultKey(budsKey)
      })
    return () => {
      cancelled = true
    }
  }, [courseId, dateKey, timeZone, activeTab, budsKey])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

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

  const seasonDates = formatSeasonRangeLabel(season?.seasonStart, season?.seasonEnd)
  const termStatus = season && timeZone ? courseTermStatus(season.seasonStart, season.seasonEnd, timeZone) : null

  return (
    <InstructorShell
      activeTab="courses"
      onNavigate={onNavigate}
      instructorName={user?.fullName ?? 'Instructor'}
      wideContent
      screenTitle={activeTab === 'forms' ? 'Course forms' : activeTab === 'schedule' ? 'Course schedule' : 'Course details'}
      onBack={onBack}
    >
      <div className="flex flex-col px-margin-screen pt-5">
        {loading ? (
          <SkeletonCards label="Loading course" count={1} className="py-4" />
        ) : error ? (
          <AlertMessage>{error}</AlertMessage>
        ) : !meta ? (
          <EmptyState title="Course not found" description="It may have been deleted, or it belongs to another instructor." />
        ) : (
          <div className="flex flex-col gap-4 pb-10">
            <section aria-label="Course overview" className="relative isolate overflow-hidden rounded-2xl bg-surface-container-low p-card-padding">
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className="course-overview-wave-box">
                  <div className="course-overview-wave" />
                  <div className="course-overview-wave course-overview-wave-two" />
                  <div className="course-overview-wave course-overview-wave-three" />
                </div>
              </div>
              <div className="relative z-10 flex flex-col gap-3.5">
                <h2 className="min-w-0 text-2xl font-bold leading-tight tracking-tight text-on-surface sm:text-3xl">{meta.name}</h2>
                {meta.courseTypeName ? <p className="-mt-1 text-sm text-on-surface-variant">{meta.courseTypeName}</p> : null}
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5">
                    {status === 'cancelled' || status === 'completed' || status === 'draft' ? <span className={`inline-flex min-h-8 items-center rounded-full px-2.5 text-xs font-semibold ${status === 'cancelled' ? 'bg-error-container text-on-error-container' : 'bg-slate-100 text-slate-700'}`}>{status === 'cancelled' ? 'Cancelled' : status === 'completed' ? 'Completed' : 'Draft'}</span> : termStatus ? <span className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold ${termStatus === 'Active' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}><span aria-hidden="true" className={`size-1.5 rounded-full ${termStatus === 'Active' ? 'bg-emerald-700' : 'bg-slate-500'}`} />{termStatus}</span> : null}
                    {seasonDates ? <span className="text-sm text-slate-600">{seasonDates}</span> : null}
                  </div>
                  <div className="grid gap-2 min-[360px]:grid-cols-2 sm:flex sm:shrink-0">
                    <ActionButton className="whitespace-nowrap px-2 sm:px-4" disabled={!meta} onClick={openDeck}><MaterialIcon name="fact_check" size={18} />Attendance</ActionButton>
                    <ActionButton variant="secondary" className="whitespace-nowrap px-2 sm:px-4" disabled={!meta} onClick={openEditCourse}><MaterialIcon name="edit" size={18} />Edit course</ActionButton>
                  </div>
                </div>
                <div className="pt-1">
                  <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-5">
                    <li className="flex min-w-0 items-start gap-2.5">
                      <MaterialIcon name="schedule" size={20} className="mt-0.5 shrink-0 text-slate-500" />
                      <span className="min-w-0"><span className="sr-only">Schedule</span><span className="block break-words text-sm font-medium text-slate-900">{tidyScheduleDays(meta.scheduleDetails) || 'Schedule not set'}</span></span>
                    </li>
                    <li className="flex min-w-0 items-start gap-2.5">
                      <MaterialIcon name="location_on" size={20} className="mt-0.5 shrink-0 text-slate-500" />
                      <span className="min-w-0"><span className="sr-only">Location</span><span className="block break-words text-sm font-medium text-slate-900">{meta.location?.trim() || 'Location not set'}</span>{directionsUrl(meta.location) ? <a href={directionsUrl(meta.location)!} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary underline-offset-2 hover:underline sm:min-h-8"><MaterialIcon name="directions" size={16} />Get directions</a> : null}</span>
                    </li>
                    <li className="flex min-w-0 items-start gap-2.5">
                      <MaterialIcon name="payments" size={20} className="mt-0.5 shrink-0 text-slate-500" />
                      <span className="min-w-0"><span className="sr-only">Price &amp; terms</span><span className="block break-words text-sm font-medium text-slate-900">{meta.price == null ? 'Price not set' : `${money(meta.price, meta.currency)} / Session`}{meta.paymentTermsNotes?.trim() ? ` · ${meta.paymentTermsNotes.trim()}` : ''}</span></span>
                    </li>
                  </ul>
                  {meta.paymentSchedule ? <div className="mt-4"><Popup title="Payment schedule" trigger={open => <ActionButton variant="secondary" onClick={open}>Payment schedule</ActionButton>}><CoursePaymentScheduleSummary paymentSchedule={meta.paymentSchedule} currency={meta.currency} /></Popup></div> : null}
                </div>
              </div>
            </section>

            {status === 'cancelled' ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-100 p-3"><p className="text-sm text-slate-900">This Course is cancelled. Families cannot book it.</p><ActionButton variant="secondary" onClick={() => onNavigate(instructorCourseWaitlistPath(courseId))}>Reopen options</ActionButton></div> : null}

            <CourseDetailTabBar active={activeTab} onSelect={selectTab} />

            <div id="course-tools-panel" role="tabpanel" aria-labelledby={`course-tools-${activeTab}`}>
              {activeTab === 'roster' ? (
                <CourseDetailRosterPanel
                  courseId={courseId}
                  courseCode={meta.courseCode}
                  cancelled={status === 'cancelled'}
                  maxCapacity={meta.maxCapacity}
                  slotIntervalMinutes={meta.slotIntervalMinutes}
                  selfPath={selfPath}
                  onNavigate={onNavigate}
                  onToast={setToast}
                  roster={swimmers}
                  rosterLoading={roster.loading}
                  rosterError={roster.error}
                  onRosterChanged={roster.refresh}
                />
              ) : null}
              {activeTab === 'schedule' ? (
                <CourseDetailSchedulePanel
                  courseId={courseId}
                  selectedChildId={new URLSearchParams(search).get('child') ?? undefined}
                  onNavigate={onNavigate}
                />
              ) : null}
              {activeTab === 'forms' ? (
                <CourseDetailFormsPanel
                  courseId={courseId}
                  swimmers={booked}
                  enrolled={roster.data ? swimmers.length : null}
                  timeZone={meta.timezone}
                  dateKey={dateKey}
                  templates={templates.data ?? EMPTY_TEMPLATES}
                  templatesLoading={templates.loading}
                  templatesError={templates.error}
                  onRetryTemplates={templates.refresh}
                  onFormsChanged={() => { setFormsVersion((value) => value + 1); return templates.refresh() }}
                  buds={budsKey === budsResultKey ? buds : null}
                  budsLoading={Boolean(budsKey && budsKey !== budsResultKey)}
                  budsError={budsKey === budsResultKey ? budsError : null}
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
              {activeTab === 'share' ? <CourseDetailSharePanel courseCode={meta.courseCode} cancelled={status === 'cancelled'} onOpenBooking={() => selectTab('roster')} onToast={setToast} /> : null}
            </div>
          </div>
        )}
      </div>

      {toast ? (
        <div
          className="pointer-events-none fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] max-w-[90vw] left-1/2 z-50 md:bottom-8 -translate-x-1/2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-lg"
          role="status"
        >
          {toast}
        </div>
      ) : null}
    </InstructorShell>
  )
}
