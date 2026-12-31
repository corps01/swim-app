import { useStudentWords } from '../../contexts/useStudentWords'
import { SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { useEffect, useMemo, useState } from 'react'
import { DeckRoster, type DeckRosterFilter, type RosterStudent } from './DeckRoster'
import { ShareSessionLink } from '../../components/ShareSessionLink'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { SessionComplete } from '../../components/instructor/SessionComplete'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { shiftCalendarDate } from '../../lib/instructorCalendar'
import { directionsUrl } from '../../lib/directions'
import { fetchSessionDeckCourse, fetchSessionDeckSwimmers } from '../../lib/api/sessionDeck'
import { fetchInstructorSessions, fetchSessionOutcomes, type InstructorSession, type SessionOutcome } from '../../lib/api/schedule'
import { fetchInstructorSession, fetchSessionCompletions, sessionId, type SessionCompletion } from '../../lib/api/sessionCompletion'
import { clockLabel, sessionDateLabel, zoneLabel } from '../../lib/scheduleText'
import { exactRosterPath } from '../../lib/sessionRoster'
import { normalizeClock } from '../../lib/courseSchedule'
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
import { fetchParentCourseForms, formComplianceKey } from '../../lib/api/forms'
import { fetchDeckFitness, type DeckFitness } from '../../lib/api/budsClearance'
import { loadSessionAttendance, persistAttendanceMark } from '../../lib/api/attendance'
import type { ParentCourseForm } from '../../types/questionnaire'
import { countAttendance, saveDeviceAttendance, type AttendanceMark } from '../../lib/sessionAttendance'
import { calendarDayHeading, formatCalendarDateKey, isCalendarDateKey, isoWeekdayFromDateKey } from '../../lib/timeZone/calendar'
import { getDeviceTimeZone } from '../../lib/timeZone/device'
import { AlertMessage, Button, EmptyState, MaterialIcon, StatusBadge } from '../../components/ui'
import { CompactCourseHeader } from '../../components/home/CompactCourseHeader'
import { accentForCourse } from '../../lib/courseAccent'

interface InstructorSessionPageProps {
  courseId: string
  onNavigate: (path: string) => void
}
interface Roster {
  course: NonNullable<Awaited<ReturnType<typeof fetchSessionDeckCourse>>>
  date: string
  /** One Session for an exact link. Every booked Session of the day for a date link. */
  sessions: InstructorSession[]
  students: RosterStudent[]
  synced: boolean
  warning: string | null
}

export function InstructorSessionPage({ courseId, onNavigate }: InstructorSessionPageProps) {
  const words = useStudentWords()
  const { search, goBack, replace } = useAppPath()
  const { user } = useAuth()
  const instructorId = user?.id
  const params = new URLSearchParams(search)
  const dateParam = params.get('date')?.trim() ?? ''
  const rawSlot = params.get('slot')
  const slotStart = rawSlot && /^\d{4}$/.test(rawSlot) ? normalizeClock(`${rawSlot.slice(0, 2)}:${rawSlot.slice(2)}`) : null
  const baseDate = params.get('session'), baseStart = normalizeClock(params.get('start'))
  const calendarReturn = params.get('from') ?? undefined
  const filter = (['cleared', 'alert', 'missing'] as DeckRosterFilter[]).find(item => item === params.get('show')) ?? 'all'

  const [roster, setRoster] = useState<Roster | null>(null)
  const [complianceByKey, setComplianceByKey] = useState<Map<string, ParentCourseForm[]> | null>(null)
  const [fitnessByChild, setFitnessByChild] = useState<Map<string, DeckFitness> | null>(null)
  const [marks, setMarks] = useState<Record<string, AttendanceMark>>({})
  const [pendingMarks, setPendingMarks] = useState(() => new Set<string>())
  const [failedMarks, setFailedMarks] = useState<Record<string, { mark: AttendanceMark; message: string }>>({})
  const [outcomes, setOutcomes] = useState<SessionOutcome[] | null>(null)
  const [completions, setCompletions] = useState<Map<string, SessionCompletion> | null>(null)
  const [recordsError, setRecordsError] = useState<string | null>(null)
  // A newer version drops any answer still on its way, so it cannot undo what was just saved.
  const [recordsVersion, setRecordsVersion] = useState(0)
  const loadRecords = () => setRecordsVersion(version => version + 1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [unscheduled, setUnscheduled] = useState<{ date: string; next: InstructorSession | null; courseName: string; cancelled?: InstructorSession } | null>(null)
  const [attempt, setAttempt] = useState(0)
  function retry() {
    setLoading(true)
    setError(null)
    setRoster(null)
    setAttempt(previous => previous + 1)
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        setUnscheduled(null)
        const course = await fetchSessionDeckCourse(courseId)
        if (!instructorId || !course) throw new Error('Course unavailable.')
        let date = isCalendarDateKey(dateParam) ? dateParam : formatCalendarDateKey(new Date(), course.timezone)
        let sessions: InstructorSession[]
        if (isCalendarDateKey(baseDate) && baseStart) {
          const exact = await fetchInstructorSession(courseId, baseDate, baseStart)
          sessions = exact ? [exact] : []
          date = exact?.date ?? baseDate
        } else {
          const day = await fetchInstructorSessions(date, date, courseId)
          if (rawSlot === null) {
            const open = day.filter(row => !row.cancelled), booked = open.filter(row => row.students.length)
            sessions = booked.length ? booked : open.slice(0, 1)
          } else {
            sessions = day.filter(row => row.start === slotStart)
            // An older link can name the time before a move.
            const moved = sessions.length || !slotStart ? null : await fetchInstructorSession(courseId, date, slotStart)
            if (moved) { sessions = [moved]; date = moved.date }
          }
        }
        const stopped = sessions.length === 1 && sessions[0].cancelled ? sessions[0] : undefined
        if (!sessions.length || stopped) {
          const from = shiftCalendarDate(date, 1)
          const next = await fetchInstructorSessions(from, shiftCalendarDate(from, 41), courseId).then(rows => rows.find(row => !row.cancelled) ?? null).catch(() => null)
          if (!cancelled) setUnscheduled({ date, next, courseName: course.name, cancelled: stopped })
          return
        }
        const booked = new Map(sessions.flatMap(session => session.students.map(student => [student.id, { session, oneTime: student.one_time }] as const)))
        const [people, attendance] = await Promise.all([
          booked.size ? fetchSessionDeckSwimmers(courseId, date, [...booked.keys()]) : Promise.resolve([]),
          loadSessionAttendance(instructorId, courseId, date),
        ])
        const students = people.filter(person => booked.has(person.childId)).map(person => ({ ...person, ...booked.get(person.childId)!, slotStartTime: booked.get(person.childId)!.session.start }))
        if (students.length !== booked.size) throw new Error('The roster changed. Reload it.')
        if (cancelled) return
        setComplianceByKey(null)
        setFitnessByChild(null)
        setFailedMarks({})
        setMarks(attendance.marks)
        setRoster({ course, date, sessions, students, synced: attendance.synced, warning: attendance.warning })
      } catch (err) {
        if (!cancelled) setError(formatAppError(err))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [courseId, dateParam, slotStart, rawSlot, baseDate, baseStart, instructorId, attempt])

  const date = roster?.date
  useEffect(() => {
    if (!date) return
    let cancelled = false
    Promise.all([fetchSessionCompletions(date, date, courseId), fetchSessionOutcomes({ from: date, to: date })]).then(([done, results]) => {
      if (cancelled) return
      setCompletions(new Map(done.map(row => [sessionId(row), row])))
      setOutcomes(results.filter(row => row.class_id === courseId))
      setRecordsError(null)
    }, err => { if (!cancelled) setRecordsError(formatAppError(err)) })
    return () => { cancelled = true }
  }, [courseId, date, recordsVersion])

  useEffect(() => {
    if (!roster?.students.length) return
    let cancelled = false
    const failed = (err: unknown) => { if (!cancelled) setError(formatAppError(err)) }
    const childIds = roster.students.map(student => student.childId)
    void fetchDeckFitness({ courseId, childIds, dateKey: roster.date, timeZone: roster.course.timezone, startTime: roster.sessions[0].start })
      .then(next => { if (!cancelled) setFitnessByChild(next) }).catch(failed)
    void fetchParentCourseForms(childIds.map(childId => ({ childId, courseId })), roster.date)
      .then(next => { if (!cancelled) setComplianceByKey(next) }).catch(failed)
    return () => { cancelled = true }
  }, [courseId, roster])

  const students = useMemo(() => roster?.students ?? [], [roster])
  const counts = useMemo(() => countAttendance(Object.fromEntries(students.filter(s => marks[s.childId]).map(s => [s.childId, marks[s.childId]])), students.length), [marks, students])
  const formPendingByChild = useMemo(() => new Map(students.map(student => [student.childId,
    (complianceByKey?.get(formComplianceKey(student.childId, courseId)) ?? []).some(form => !form.signed && (form.isDailyBuds || form.isMandatoryForEnrollment))])),
  [students, complianceByKey, courseId])

  function saveCompletion(next: SessionCompletion) {
    setCompletions(current => new Map(current).set(sessionId(next), next))
    loadRecords()
  }

  async function setAttendance(childId: string, next: AttendanceMark) {
    if (!roster || !user?.id || pendingMarks.has(childId)) return
    setPendingMarks(current => new Set(current).add(childId))
    setFailedMarks(current => Object.fromEntries(Object.entries(current).filter(([id]) => id !== childId)))
    const previous = marks[childId] ?? 'unmarked'
    setMarks(current => ({ ...current, [childId]: next }))
    try {
      if (roster.synced) {
        await persistAttendanceMark({ courseId, dateKey: roster.date, childId, mark: next, markedBy: user.id })
        loadRecords()
      } else saveDeviceAttendance(user.id, courseId, roster.date, childId, next)
    } catch (err) {
      setMarks(current => ({ ...current, [childId]: previous }))
      setFailedMarks(current => ({ ...current, [childId]: { mark: next, message: formatAppError(err) } }))
    } finally {
      setPendingMarks(current => new Set([...current].filter(id => id !== childId)))
    }
  }

  const only = roster?.sessions.length === 1 ? roster.sessions[0] : null
  const rosterPath = only ? exactRosterPath(only, calendarReturn) : instructorSessionPath(courseId, date, { from: calendarReturn })
  const first = roster?.sessions[0], last = roster?.sessions.at(-1)
  const places = [...new Set(roster?.sessions.map(session => session.place?.trim()).filter(Boolean))]
  const mapsUrl = directionsUrl(places.length === 1 ? places[0]! : null)
  const interval = roster?.course.slotIntervalMinutes
  const left = outcomes?.filter(row => row.kind === 'cancelled' && !row.rebooked_at && roster?.sessions.some(s => s.base_date === row.base_date && s.base_start === row.base_start)) ?? []
  const presentPercent = students.length === 0 ? 0 : Math.round((counts.present / students.length) * 100)

  return (
    <InstructorShell
      activeTab="agenda"
      onNavigate={onNavigate}
      instructorName={user?.fullName ?? 'Instructor'}
      screenTitle="Session roster"
      onBack={() => goBack(instructorBackTarget(search, date ? `${INSTRUCTOR_HOME_PATH}?date=${date}` : INSTRUCTOR_HOME_PATH))}
    >
      <div className="flex flex-col gap-4 px-margin-screen pb-10 pt-5">
        {loading ? (
          <SkeletonCards label="Loading Session roster" count={4} className="py-4" />
        ) : unscheduled ? (
          <EmptyState
            icon="event_busy"
            title={unscheduled.cancelled ? 'This Session is cancelled' : 'No Session at this time'}
            description={`${unscheduled.courseName} · ${sessionDateLabel(unscheduled.date)}${unscheduled.cancelled ? ` · ${clockLabel(unscheduled.cancelled.start)}${unscheduled.cancelled.note ? ` · ${unscheduled.cancelled.note}` : ''}` : ''}.${unscheduled.next ? ` The next one is ${sessionDateLabel(unscheduled.next.date)} at ${clockLabel(unscheduled.next.start)}.` : ''}`}
            action={<div className="flex flex-wrap justify-center gap-2">
              {unscheduled.next ? <Button onClick={() => onNavigate(exactRosterPath(unscheduled.next!, calendarReturn))}>Open next Session</Button> : null}
              <Button variant="secondary" onClick={() => onNavigate(instructorCalendarPath({ date: unscheduled.date }))}>Open calendar</Button>
            </div>}
          />
        ) : roster && first && last ? (
          <section aria-label="Session" className="flex flex-col gap-3">
            <CompactCourseHeader
              accent={accentForCourse(courseId)}
              title={roster.course.name}
              aside={(
                <button
                  type="button"
                  onClick={() => onNavigate(instructorCourseDetailPath(courseId, { date, from: 'deck', returnTo: rosterPath }))}
                  className="-my-2.5 inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-sky-800"
                >
                  <span className="first-letter:uppercase"><span className="max-[359px]:sr-only">Course </span>details</span>
                  <MaterialIcon name="arrow_forward" size={16} />
                </button>
              )}
            />
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1"><MaterialIcon name="calendar_today" size={16} className="text-sky-700" />{calendarDayHeading(roster.date, roster.course.timezone)}</span>
              <span className="inline-flex items-center gap-1"><MaterialIcon name="schedule" size={16} className="text-sky-700" />
                {clockLabel(first.start)} – {clockLabel(last.end)}{first.timezone !== getDeviceTimeZone() ? ` ${zoneLabel(first.timezone, first.starts_at)}` : ''}</span>
              <span className="inline-flex items-center gap-1"><MaterialIcon name="location_on" size={16} className="text-sky-700" />{places.join(', ') || 'Location not set'}</span>
              {only?.moved ? <StatusBadge tone="attention">Moved from {sessionDateLabel(only.base_date)} {clockLabel(only.base_start)}</StatusBadge> : null}
              {mapsUrl ? <a href={mapsUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 font-semibold text-primary underline-offset-2 hover:underline"><MaterialIcon name="directions" size={16} />Get directions</a> : null}
            </p>
            {only && !only.cancelled ? <ShareSessionLink link={{ courseId, date: only.base_date, start: only.base_start }} instructor onNavigate={onNavigate} /> : null}
            {only?.note ? <p className="text-sm text-slate-700">{only.note}</p> : null}
            {students.length > 0 ? (
              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                  <p className="text-slate-600">
                    <span className="font-semibold text-slate-900">{counts.present}</span> of {students.length} present
                    {counts.absent > 0 ? ` · ${counts.absent} absent` : ''}
                  </p>
                  <p className="text-xs text-slate-500">{counts.unmarked} unmarked</p>
                </div>
                <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={presentPercent} aria-label={`${words.Many} present`} className="mt-2 h-2 overflow-hidden rounded bg-slate-100">
                  <div className="h-full bg-sky-700" style={{ width: `${presentPercent}%` }} />
                </div>
                <p role="status" className="mt-2 flex items-center gap-1.5 text-xs text-slate-600">
                  <MaterialIcon name={pendingMarks.size ? 'sync' : Object.keys(failedMarks).length ? 'error' : roster.warning ? 'cloud_off' : 'cloud_done'} size={16}
                    className={Object.keys(failedMarks).length ? 'text-red-600' : roster.warning ? 'text-amber-600' : 'text-sky-700'} />
                  {pendingMarks.size ? 'Saving attendance…' : Object.keys(failedMarks).length ? 'Some attendance was not saved.'
                    : roster.warning ?? (counts.unmarked === students.length ? 'No attendance recorded.' : 'Attendance saved.')}
                </p>
              </div>
            ) : null}
            {left.length ? <p className="text-sm text-slate-600">Cancelled: {left.map(row => row.student).join(', ')}</p> : null}
            {only && students.length > 0 ? <SessionComplete session={only} completion={completions?.get(sessionId(only))}
              onChange={saveCompletion} /> : null}
          </section>
        ) : null}

        {error ? (
          <div className="flex flex-col items-start gap-2">
            <AlertMessage>{error}</AlertMessage>
            <Button disabled={pendingMarks.size > 0} variant="secondary" onClick={retry}>Retry loading roster</Button>
          </div>
        ) : null}
        {!loading && recordsError ? (
          <div className="flex flex-col items-start gap-2">
            <AlertMessage>No-shows and completion could not be loaded. {recordsError}</AlertMessage>
            <Button variant="secondary" onClick={() => loadRecords()}>Try again</Button>
          </div>
        ) : null}

        {!loading && only && interval && !only.moved ? (
          <Button variant="secondary" disabled={pendingMarks.size > 0} onClick={() => onNavigate(
            instructorTimeSlotPath(courseId, only.base_start, { day: isoWeekdayFromDateKey(only.base_date), date: only.date, from: rosterPath }),
          )}>Manage weekly assignments</Button>
        ) : null}
        {!loading && roster ? (
          <DeckRoster
            sessions={roster.sessions}
            swimmers={students}
            marks={marks}
            pendingMarks={pendingMarks}
            failedMarks={failedMarks}
            outcomes={outcomes}
            completions={completions}
            fitnessByChild={fitnessByChild ?? new Map()}
            formPendingByChild={formPendingByChild}
            checksAvailable={complianceByKey !== null && fitnessByChild !== null}
            filter={filter}
            onFilter={next => { const query = new URLSearchParams(search); if (next === 'all') query.delete('show'); else query.set('show', next); replace(`${instructorSessionPath(courseId)}${query.size ? `?${query}` : ''}`) }}
            onOpenSwimmer={childId => onNavigate(instructorSwimmerPath(childId, { from: rosterPath }))}
            onOpenSignedForm={(childId) => {
              const submissionId = fitnessByChild?.get(childId)?.submissionId
              if (submissionId) onNavigate(instructorSubmissionPath(submissionId, { from: 'deck', returnTo: rosterPath, courseId, date: roster.date }))
            }}
            onMarkAttendance={(childId, mark) => void setAttendance(childId, mark)}
            onOutcome={(outcome, mark) => {
              setOutcomes(current => [outcome, ...(current ?? []).filter(row => row.id !== outcome.id)])
              if (mark) setMarks(current => ({ ...current, [outcome.child_id]: mark }))
              else void loadSessionAttendance(user!.id, courseId, roster.date).then(next => setMarks(next.marks), err => setError(formatAppError(err)))
              loadRecords()
            }}
            onCompletion={saveCompletion}
            onOpenSession={session => onNavigate(exactRosterPath(session, rosterPath))}
            onShare={() => onNavigate(instructorCourseDetailPath(courseId, { tab: 'share', from: 'deck', returnTo: rosterPath, date }))}
            onLogProgress={childId => onNavigate(instructorProgressLogPath({ childId, courseId, date, returnTo: rosterPath }))}
          />
        ) : null}
      </div>
    </InstructorShell>
  )
}
