import { SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { useEffect, useMemo, useState } from 'react'
import { DeckRoster, type DeckRosterFilter } from './DeckRoster'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { fetchInstructorCalendar } from '../../lib/api/instructorCalendar'
import { shiftCalendarDate, type CalendarSession } from '../../lib/instructorCalendar'
import { directionsUrl } from '../../lib/directions'
import { fetchSessionDeckCourse, fetchSessionDeckSwimmers, type SessionDeckSwimmer } from '../../lib/api/sessionDeck'
import { formatTimeRange12h, normalizeClock, tidyScheduleDays } from '../../lib/courseSchedule'
import { formatAppError } from '../../lib/errors'
import {
  INSTRUCTOR_HOME_PATH,
  instructorBackTarget,
  instructorCourseDetailPath,
  instructorProgressLogPath,
  instructorSessionPath,
  instructorTimeSlotPath,
  instructorCalendarPath,
  instructorSubmissionPath,
  instructorSwimmerPath,
} from '../../lib/appNavigation'
import {
  fetchParentCourseForms,
  formComplianceKey,
} from '../../lib/api/forms'
import { fetchDeckFitness, type DeckFitness } from '../../lib/api/budsClearance'
import { loadSessionAttendance, persistAttendanceMark } from '../../lib/api/attendance'
import type { ParentCourseForm } from '../../types/questionnaire'
import {
  countAttendance,
  saveDeviceAttendance,
  type AttendanceMark,
} from '../../lib/sessionAttendance'
import {
  calendarDayHeading,
  calendarMonthDayLabel,
  formatCalendarDateKey,
  isCalendarDateKey,
} from '../../lib/timeZone/calendar'
import { AlertMessage, Button, EmptyState, MaterialIcon } from '../../components/ui'
import { CompactCourseHeader } from '../../components/home/CompactCourseHeader'
import { accentForCourse } from '../../lib/courseAccent'


interface InstructorSessionPageProps {
  courseId: string
  onNavigate: (path: string) => void
}

export function InstructorSessionPage({ courseId, onNavigate }: InstructorSessionPageProps) {
  const { search, goBack } = useAppPath()
  const { user } = useAuth()
  const instructorId = user?.id
  const params = new URLSearchParams(search)
  const dateParam = params.get('date')?.trim() ?? ''
  const rawSlot = params.get('slot')
  const slotStart = rawSlot && /^\d{4}$/.test(rawSlot) ? normalizeClock(`${rawSlot.slice(0, 2)}:${rawSlot.slice(2)}`) : null
  const calendarReturn = params.get('from') ?? undefined

  const [courseMeta, setCourseMeta] = useState<Awaited<ReturnType<typeof fetchSessionDeckCourse>> | null>(
    null,
  )
  const [dateKey, setDateKey] = useState<string | null>(isCalendarDateKey(dateParam) ? dateParam : null)
  const [sessionSlot, setSessionSlot] = useState<CalendarSession | null>(null)
  const [swimmers, setSwimmers] = useState<SessionDeckSwimmer[]>([])
  const [complianceByKey, setComplianceByKey] = useState<Map<string, ParentCourseForm[]> | null>(null)
  const [fitnessByChild, setFitnessByChild] = useState<Map<string, DeckFitness> | null>(null)
  const [marks, setMarks] = useState<Record<string, AttendanceMark>>({})
  const [pendingMarks, setPendingMarks] = useState(() => new Set<string>())
  const [attendanceMode, setAttendanceMode] = useState<'device' | 'server' | null>(null)
  const [attendanceWarning, setAttendanceWarning] = useState<string | null>(null)
  const [filter, setFilter] = useState<DeckRosterFilter>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [unscheduled, setUnscheduled] = useState<{ date: string; next: string | null; courseName: string } | null>(null)
  const [attempt, setAttempt] = useState(0)
  function retry() {
    setLoading(true)
    setAttendanceMode(null)
    setError(null)
    setAttempt(previous => previous + 1)
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
        try {
          setUnscheduled(null)
          const meta = await fetchSessionDeckCourse(courseId)
          const sessionDate = isCalendarDateKey(dateParam)
            ? dateParam
            : formatCalendarDateKey(new Date(), meta?.timezone || 'UTC')
          if (!instructorId || !meta) throw new Error('Course unavailable.')
          const [roster, calendar] = await Promise.all([
            fetchSessionDeckSwimmers(courseId, sessionDate),
            fetchInstructorCalendar(instructorId, sessionDate, sessionDate, courseId),
          ])
          const sessions = calendar.sessions.filter(item => !item.cancelled && (rawSlot === null || item.start === slotStart))
          if (!sessions.length) {
            const upcoming = await fetchInstructorCalendar(instructorId, shiftCalendarDate(sessionDate, 1), shiftCalendarDate(sessionDate, 42), courseId)
              .then(result => result.sessions.filter(item => !item.cancelled).map(item => item.date).sort()[0] ?? null)
              .catch(() => null)
            if (cancelled) return
            setAttendanceMode(null)
            setSwimmers([])
            setUnscheduled({ date: sessionDate, next: upcoming, courseName: meta.name })
            return
          }
          const assigned = new Map(sessions.flatMap(item => item.childIds.map(id => [id, item.start] as const)))
          const students = roster.filter(student => assigned.has(student.childId))
          if (students.length !== assigned.size) throw new Error('The assignments changed. Reload the roster.')
          const attendance = await loadSessionAttendance(instructorId, courseId, sessionDate)
          if (cancelled) return
          setComplianceByKey(null)
          setFitnessByChild(null)
          setCourseMeta(meta)
          setDateKey(sessionDate)
          setSwimmers(students.map(student => ({ ...student, slotStartTime: assigned.get(student.childId)! })))
          const first = sessions[0]
          setSessionSlot(sessions.length === 1 ? first : { ...first, start: first.windowStart, end: first.windowEnd, recurringStart: null })
          setAttendanceMode(attendance.synced ? 'server' : 'device')
          setMarks(attendance.marks)
          setAttendanceWarning(attendance.warning)
        } catch (err) {
          if (!cancelled) setError(formatAppError(err))
        } finally {
          if (!cancelled) setLoading(false)
        }
    }
    void load()
    return () => { cancelled = true }
  }, [courseId, dateParam, slotStart, rawSlot, instructorId, attempt])

  useEffect(() => {
    if (!courseMeta || !dateKey || swimmers.length === 0) return
    let cancelled = false
    void fetchDeckFitness({
      courseId,
      childIds: swimmers.map((swimmer) => swimmer.childId),
      dateKey,
      timeZone: courseMeta.timezone,
      startTime: sessionSlot?.start ?? null,
    })
      .then((next) => {
        if (!cancelled) setFitnessByChild(next)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(formatAppError(err))
      })
    return () => {
      cancelled = true
    }
  }, [courseId, courseMeta, dateKey, sessionSlot?.start, swimmers])

  useEffect(() => {
    if (!dateKey || swimmers.length === 0) return
    let cancelled = false
    void fetchParentCourseForms(swimmers.map((swimmer) => ({ childId: swimmer.childId, courseId })), dateKey)
      .then((next) => {
        if (!cancelled) setComplianceByKey(next)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(formatAppError(err))
      })
    return () => {
      cancelled = true
    }
  }, [swimmers, courseId, dateKey])

  const counts = useMemo(() => countAttendance(Object.fromEntries(swimmers.filter(s => marks[s.childId]).map(s => [s.childId, marks[s.childId]])), swimmers.length), [marks, swimmers])

  const formPendingByChild = useMemo(() => {
    const pending = new Map<string, boolean>()
    for (const swimmer of swimmers) {
      const forms = complianceByKey?.get(formComplianceKey(swimmer.childId, courseId)) ?? []
      pending.set(swimmer.childId, forms.some((form) => !form.signed && (form.isDailyBuds || form.isMandatoryForEnrollment)))
    }
    return pending
  }, [swimmers, complianceByKey, courseId])

  async function setAttendance(childId: string, next: AttendanceMark) {
    if (!dateKey || !user?.id) return
    if (pendingMarks.has(childId)) return
    setPendingMarks(current => new Set(current).add(childId))
    const previous = marks[childId] ?? 'unmarked'
    setMarks(current => ({ ...current, [childId]: next }))
    try {
      if (attendanceMode === 'device') {
        saveDeviceAttendance(user.id, courseId, dateKey, childId, next)
      } else {
        await persistAttendanceMark({ courseId, dateKey, childId, mark: next, markedBy: user.id })
      }
    } catch (err) {
      setMarks(current => ({ ...current, [childId]: previous }))
      setError(formatAppError(err))
    } finally {
      setPendingMarks(current => {
        const remaining = new Set(current)
        remaining.delete(childId)
        return remaining
      })
    }
  }

  const rosterPath = instructorSessionPath(courseId, dateKey ?? undefined, { slotStart: slotStart ?? undefined, from: calendarReturn })
  const timeLabel = sessionSlot
    ? formatTimeRange12h(sessionSlot.start, sessionSlot.end)
    : tidyScheduleDays(courseMeta?.scheduleDetails) || 'Session time TBD'

  const locationLabel =
    sessionSlot?.location?.trim() ||
    sessionSlot?.locationDetail?.trim() ||
    courseMeta?.location?.trim() ||
    'Location TBD'
  const mapsUrl = directionsUrl(sessionSlot?.location || courseMeta?.location)

  const poolTimeZone = courseMeta?.timezone
  const dateHeading = dateKey && poolTimeZone ? calendarDayHeading(dateKey, poolTimeZone) : 'Today'

  const footerDateLabel = dateKey && poolTimeZone ? calendarMonthDayLabel(dateKey, poolTimeZone) : ''

  const presentPercent = swimmers.length === 0 ? 0 : Math.round((counts.present / swimmers.length) * 100)

  return (
    <InstructorShell
      activeTab="agenda"
      onNavigate={onNavigate}
      instructorName={user?.fullName ?? 'Instructor'}
      screenTitle="Session roster"
      onBack={() =>
        goBack(
          instructorBackTarget(search, dateKey ? `${INSTRUCTOR_HOME_PATH}?date=${dateKey}` : INSTRUCTOR_HOME_PATH),
        )
      }
    >
      <div className="flex flex-col gap-4 px-margin-screen pb-10 pt-5">
        {loading ? (
          <SkeletonCards label="Loading Session roster" count={4} className="py-4" />
        ) : unscheduled ? (
          <EmptyState
            icon="event_busy"
            title="No Session on this date"
            description={`${unscheduled.courseName} has no scheduled Session ${rawSlot === null ? 'on' : 'at this time on'} ${calendarMonthDayLabel(unscheduled.date, 'UTC')}.${unscheduled.next ? ` The next one is ${calendarMonthDayLabel(unscheduled.next, 'UTC')}.` : ''}`}
            action={<div className="flex flex-wrap justify-center gap-2">
              {unscheduled.next ? <Button type="button" onClick={() => {
                setLoading(true)
                onNavigate(instructorSessionPath(courseId, unscheduled.next!, { from: calendarReturn }))
              }}>Open next Session</Button> : null}
              <Button type="button" variant="secondary" onClick={() => onNavigate(instructorCalendarPath({ date: unscheduled.date }))}>Open calendar</Button>
            </div>}
          />
        ) : error && !courseMeta ? null : (
          <section aria-label="Session" className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
            <CompactCourseHeader
              accent={accentForCourse(courseId)}
              title={courseMeta?.name ?? 'Course session'}
              aside={(
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(
                      instructorCourseDetailPath(courseId, {
                        date: dateKey ?? undefined,
                        from: 'deck', returnTo: rosterPath,
                      }),
                    )
                  }
                  className="-my-2.5 inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-sky-800"
                >
                  <span className="first-letter:uppercase"><span className="max-[359px]:sr-only">Course </span>details</span>
                  <MaterialIcon name="arrow_forward" size={16} />
                </button>
              )}
            />
            <div className="p-4">
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1">
                <MaterialIcon name="calendar_today" size={16} className="text-sky-700" />
                {dateHeading}
              </span>
              <span className="inline-flex items-center gap-1">
                <MaterialIcon name="schedule" size={16} className="text-sky-700" />
                {timeLabel}
              </span>
              <span className="inline-flex items-center gap-1">
                <MaterialIcon name="location_on" size={16} className="text-sky-700" />
                {locationLabel}
              </span>
              {mapsUrl ? <a href={mapsUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 font-semibold text-primary underline-offset-2 hover:underline sm:min-h-0"><MaterialIcon name="directions" size={16} />Get directions</a> : null}
            </p>
            {swimmers.length > 0 ? (
              <div className="mt-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                  <p className="text-slate-600">
                    <span className="font-semibold text-slate-900">{counts.present}</span> of {swimmers.length} present
                    {counts.absent > 0 ? ` · ${counts.absent} absent` : ''}
                  </p>
                  <p className="text-xs text-slate-500">{counts.unmarked} unmarked</p>
                </div>
                <div
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={presentPercent}
                  aria-label="Students present"
                  className="mt-2 h-2 overflow-hidden rounded bg-slate-100"
                >
                  <div className="h-full bg-sky-700" style={{ width: `${presentPercent}%` }} />
                </div>
              </div>
            ) : null}
            </div>
          </section>
        )}

        {error ? (
          <div className="flex flex-col items-start gap-2">
            <AlertMessage>{error}</AlertMessage>
            <Button type="button" disabled={pendingMarks.size > 0} variant="secondary" onClick={retry}>Retry loading roster</Button>
          </div>
        ) : null}

        {!loading && attendanceMode && sessionSlot?.recurringStart && (
          <Button variant="secondary" disabled={pendingMarks.size > 0} onClick={() => onNavigate(
            instructorTimeSlotPath(courseId, sessionSlot.recurringStart!, { day: sessionSlot.day, date: sessionSlot.date, from: rosterPath })
          )}>Manage weekly assignments</Button>
        )}
        {!loading && attendanceMode ? (
          <DeckRoster
            swimmers={swimmers}
            marks={marks}
            pendingMarks={pendingMarks}
            fitnessByChild={fitnessByChild ?? new Map()}
            formPendingByChild={formPendingByChild}
            checksAvailable={complianceByKey !== null && fitnessByChild !== null}
            filter={filter}
            onFilter={setFilter}
            onOpenSwimmer={(childId) =>
              onNavigate(
                instructorSwimmerPath(childId, {
                  from: rosterPath,
                }),
              )
            }
            onOpenSignedForm={(childId) => {
              const submissionId = fitnessByChild?.get(childId)?.submissionId
              if (!submissionId) return
              onNavigate(
                instructorSubmissionPath(submissionId, {
                  from: 'deck', returnTo: rosterPath,
                  courseId,
                  date: dateKey,
                }),
              )
            }}
            onMarkAttendance={(childId, mark) => void setAttendance(childId, mark)}
            onShare={() =>
              onNavigate(
                instructorCourseDetailPath(courseId, { tab: 'share', from: 'deck', returnTo: rosterPath, date: dateKey ?? undefined }),
              )
            }
            onLogProgress={(childId) => onNavigate(instructorProgressLogPath({ childId, courseId, date: dateKey, returnTo: rosterPath }))}
          />
        ) : null}

        {!loading && !error && swimmers.length > 0 ? (
          <footer role="status" className="flex items-center justify-center gap-1.5 pb-8 pt-2 text-xs text-slate-500">
            <MaterialIcon
              name={pendingMarks.size ? 'sync' : attendanceWarning ? 'cloud_off' : 'cloud_done'}
              size={16}
              className={attendanceWarning ? 'text-amber-600' : 'text-sky-700'}
            />
            {pendingMarks.size ? 'Saving attendance…' : attendanceWarning ?? (counts.unmarked === swimmers.length ? `No attendance recorded for ${footerDateLabel}.` : `Attendance saved for ${footerDateLabel}.`)}
          </footer>
        ) : null}
      </div>
    </InstructorShell>
  )
}
