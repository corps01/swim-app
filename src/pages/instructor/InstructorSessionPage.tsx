import { SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { DeckRoster, type DeckRosterFilter } from './DeckRoster'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { fetchInstructorAgenda, type AgendaSession } from '../../lib/api/agenda'
import { fetchSessionDeckCourse, fetchSessionDeckSwimmers, type SessionDeckSwimmer } from '../../lib/api/sessionDeck'
import { buildCourseSlots, formatTimeRange12h, normalizeClock } from '../../lib/courseSchedule'
import { formatAppError } from '../../lib/errors'
import {
  INSTRUCTOR_HOME_PATH,
  instructorBackTarget,
  instructorCourseDetailPath,
  instructorProgressLogPath,
  instructorSessionPath,
  instructorShareCoursePath,
  instructorSubmissionPath,
  instructorSwimmerPath,
} from '../../lib/appNavigation'
import {
  fetchParentCourseForms,
  formComplianceKey,
} from '../../lib/api/forms'
import { fetchDeckFitness, type DeckFitness } from '../../lib/api/budsClearance'
import { attendanceTableMissing, loadSessionAttendance, persistAttendanceMark } from '../../lib/api/attendance'
import type { ParentCourseForm } from '../../types/questionnaire'
import {
  countAttendance,
  replaceAttendanceMap,
  type AttendanceMark,
} from '../../lib/sessionAttendance'
import {
  calendarDayHeading,
  calendarMonthDayLabel,
  formatCalendarDateKey,
  isCalendarDateKey,
} from '../../lib/timeZone/calendar'
import { AlertMessage, Button, MaterialIcon } from '../../components/ui'
import { CompactCourseHeader } from '../../components/home/CompactCourseHeader'
import { accentForCourse } from '../../lib/courseAccent'


interface InstructorSessionPageProps {
  courseId: string
  onNavigate: (path: string) => void
}

function pickSessionForCourse(sessions: AgendaSession[], courseId: string): AgendaSession | null {
  return sessions.find((session) => session.courseId === courseId) ?? null
}

export function InstructorSessionPage({ courseId, onNavigate }: InstructorSessionPageProps) {
  const { search, goBack } = useAppPath()
  const { user } = useAuth()
  const params = new URLSearchParams(search)
  const dateParam = params.get('date')?.trim() ?? ''
  const rawSlot = params.get('slot')
  const slotStart = rawSlot && /^\d{4}$/.test(rawSlot) ? normalizeClock(`${rawSlot.slice(0, 2)}:${rawSlot.slice(2)}`) : null
  const calendarReturn = params.get('from') ?? undefined

  const [courseMeta, setCourseMeta] = useState<Awaited<ReturnType<typeof fetchSessionDeckCourse>> | null>(
    null,
  )
  const [dateKey, setDateKey] = useState<string | null>(isCalendarDateKey(dateParam) ? dateParam : null)
  const [sessionSlot, setSessionSlot] = useState<AgendaSession | null>(null)
  const [swimmers, setSwimmers] = useState<SessionDeckSwimmer[]>([])
  const [complianceByKey, setComplianceByKey] = useState<Map<string, ParentCourseForm[]> | null>(null)
  const [fitnessByChild, setFitnessByChild] = useState<Map<string, DeckFitness> | null>(null)
  const [marks, setMarks] = useState<Record<string, AttendanceMark>>({})
  const [attendanceWarning, setAttendanceWarning] = useState<string | null>(null)
  const [filter, setFilter] = useState<DeckRosterFilter>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const meta = await fetchSessionDeckCourse(courseId)
      const sessionDate = isCalendarDateKey(dateParam)
        ? dateParam
        : formatCalendarDateKey(new Date(), meta?.timezone || 'UTC')
      const [roster, agenda] = await Promise.all([
        fetchSessionDeckSwimmers(courseId, sessionDate),
        fetchInstructorAgenda(sessionDate),
      ])
      const block = pickSessionForCourse(agenda.sessions, courseId)
      const selectedSlot = slotStart && block && meta?.slotIntervalMinutes
        ? buildCourseSlots(block.startTime, block.endTime, meta.slotIntervalMinutes).find(slot => slot.start === slotStart) : null
      if (rawSlot && !selectedSlot) throw new Error('This Session time is no longer available. Return to the calendar and refresh.')
      setCourseMeta(meta)
      setDateKey(sessionDate)
      setSwimmers(
        roster.filter((swimmer) => {
          if (slotStart) return normalizeClock(block?.swimmers.find(s => s.childId === swimmer.childId)?.slotStartTime) === slotStart
          if (!swimmer.slotIntervalMinutes || swimmer.slotAssignments.length === 0) return true
          return Boolean(swimmer.slotStartTime)
        }).map(swimmer => ({ ...swimmer, slotStartTime: block?.swimmers.find(s => s.childId === swimmer.childId)?.slotStartTime ?? swimmer.slotStartTime })),
      )
      setSessionSlot(block && selectedSlot ? { ...block, startTime: selectedSlot.start, endTime: selectedSlot.end } : block)
      const attendance = await loadSessionAttendance(courseId, sessionDate)
      setMarks(attendance.marks)
      setAttendanceWarning(attendance.warning)
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setLoading(false)
    }
  }, [courseId, dateParam, slotStart, rawSlot])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    setFitnessByChild(null)
    if (!courseMeta || !dateKey || swimmers.length === 0) return
    let cancelled = false
    void fetchDeckFitness({
      courseId,
      childIds: swimmers.map((swimmer) => swimmer.childId),
      dateKey,
      timeZone: courseMeta.timezone,
      startTime: sessionSlot?.startTime ?? null,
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
  }, [courseId, courseMeta, dateKey, sessionSlot?.startTime, swimmers])

  useEffect(() => {
    setComplianceByKey(null)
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

  async function setAttendance(childId: string, next: 'present' | 'absent') {
    if (!dateKey || !user?.id) return
    const previous = marks
    const optimistic = { ...marks, [childId]: next }
    setMarks(optimistic)
    replaceAttendanceMap(courseId, dateKey, optimistic)
    try {
      await persistAttendanceMark({
        courseId,
        dateKey,
        childId,
        mark: next,
        markedBy: user.id,
      })
      setAttendanceWarning(null)
    } catch (err) {
      if (attendanceTableMissing(err)) {
        setAttendanceWarning(err instanceof Error ? err.message : 'Attendance is still on this device.')
        return
      }
      setMarks(previous)
      replaceAttendanceMap(courseId, dateKey, previous)
      setError(formatAppError(err))
    }
  }

  const timeLabel = sessionSlot
    ? formatTimeRange12h(sessionSlot.startTime, sessionSlot.endTime)
    : courseMeta?.scheduleDetails?.trim() || 'Session time TBD'

  const locationLabel =
    sessionSlot?.location?.trim() ||
    sessionSlot?.locationDetail?.trim() ||
    courseMeta?.location?.trim() ||
    'Location TBD'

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
      <div className="flex flex-col gap-4 px-margin-screen">
        {loading ? (
          <SkeletonCards label="Loading Session roster" count={4} className="py-4" />
        ) : (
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
                        from: 'deck',
                      }),
                    )
                  }
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white/20 px-2 py-1 text-xs font-bold text-white transition hover:bg-white/30"
                >
                  Course details
                  <MaterialIcon name="arrow_forward" size={16} />
                </button>
              )}
            />
            <div className="p-5">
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
                <MaterialIcon name="event" size={16} className="text-sky-700" />
                {locationLabel}
              </span>
            </p>
            {swimmers.length > 0 ? (
              <div className="mt-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                  <p className="text-slate-600">
                    <span className="font-semibold text-slate-900">{counts.present}</span> of {swimmers.length} present
                    {counts.absent > 0 ? ` · ${counts.absent} absent` : ''}
                  </p>
                  <p className="text-xs text-slate-500">Unmarked students don't count toward attendance</p>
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
          <Button type="button" variant="secondary" onClick={() => void load()}>Retry loading roster</Button>
          </div>
        ) : null}

        {!loading ? (
          <DeckRoster
            swimmers={swimmers}
            marks={marks}
            fitnessByChild={fitnessByChild ?? new Map()}
            formPendingByChild={formPendingByChild}
            checksAvailable={complianceByKey !== null && fitnessByChild !== null}
            filter={filter}
            onFilter={setFilter}
            onOpenSwimmer={(childId) =>
              onNavigate(
                instructorSwimmerPath(childId, {
                  from: instructorSessionPath(courseId, dateKey ?? undefined, { slotStart: slotStart ?? undefined, from: calendarReturn }),
                }),
              )
            }
            onOpenSignedForm={(childId) => {
              const submissionId = fitnessByChild?.get(childId)?.submissionId
              if (!submissionId) return
              onNavigate(
                instructorSubmissionPath(submissionId, {
                  from: 'deck',
                  courseId,
                  date: dateKey,
                }),
              )
            }}
            onMarkAttendance={(childId, mark) => void setAttendance(childId, mark)}
            onShare={() =>
              onNavigate(
                `${instructorShareCoursePath(courseId)}?from=${encodeURIComponent(
                  instructorSessionPath(courseId, dateKey ?? undefined, { slotStart: slotStart ?? undefined, from: calendarReturn }),
                )}`,
              )
            }
            onLogProgress={(childId) => onNavigate(instructorProgressLogPath({ childId, courseId, date: dateKey }))}
          />
        ) : null}

        {!loading && swimmers.length > 0 ? (
          <footer className="flex items-center justify-center gap-1.5 pb-8 pt-2 text-xs text-slate-500">
            <MaterialIcon
              name={attendanceWarning ? 'cloud_off' : 'cloud_done'}
              size={16}
              className={attendanceWarning ? 'text-amber-600' : 'text-sky-700'}
            />
            {attendanceWarning ?? `Attendance for ${footerDateLabel} is saved for this session.`}
          </footer>
        ) : null}
      </div>
    </InstructorShell>
  )
}
