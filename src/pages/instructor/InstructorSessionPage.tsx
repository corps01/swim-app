import { useCallback, useEffect, useMemo, useState } from 'react'
import { DeckRoster, type DeckRosterFilter } from './DeckRoster'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { fetchInstructorAgenda, type AgendaSession } from '../../lib/api/agenda'
import { fetchSessionDeckClass, fetchSessionDeckSwimmers, type SessionDeckSwimmer } from '../../lib/api/sessionDeck'
import { formatTimeRange12h } from '../../lib/classSchedule'
import { formatAppError } from '../../lib/errors'
import {
  INSTRUCTOR_HOME_PATH,
  instructorBackTarget,
  instructorClassDetailPath,
  instructorProgressLogPath,
  instructorSessionPath,
  instructorShareClassPath,
  instructorSubmissionPath,
  instructorSwimmerPath,
} from '../../lib/appNavigation'
import {
  fetchParentClassForms,
  formComplianceKey,
} from '../../lib/api/forms'
import { fetchDeckFitness, type DeckFitness } from '../../lib/api/budsClearance'
import { attendanceTableMissing, loadSessionAttendance, persistAttendanceMark } from '../../lib/api/attendance'
import type { ParentClassForm } from '../../types/questionnaire'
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
import { AlertMessage, Button, MaterialIcon, PageTopBar } from '../../components/ui'


interface InstructorSessionPageProps {
  classId: string
  onNavigate: (path: string) => void
}

function pickSessionForClass(sessions: AgendaSession[], classId: string): AgendaSession | null {
  return sessions.find((session) => session.classId === classId) ?? null
}

export function InstructorSessionPage({ classId, onNavigate }: InstructorSessionPageProps) {
  const { search, goBack } = useAppPath()
  const { user } = useAuth()
  const dateParam = new URLSearchParams(search).get('date')?.trim() ?? ''

  const [classMeta, setClassMeta] = useState<Awaited<ReturnType<typeof fetchSessionDeckClass>> | null>(
    null,
  )
  const [dateKey, setDateKey] = useState<string | null>(isCalendarDateKey(dateParam) ? dateParam : null)
  const [sessionSlot, setSessionSlot] = useState<AgendaSession | null>(null)
  const [swimmers, setSwimmers] = useState<SessionDeckSwimmer[]>([])
  const [complianceByKey, setComplianceByKey] = useState<Map<string, ParentClassForm[]> | null>(null)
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
      const meta = await fetchSessionDeckClass(classId)
      const sessionDate = isCalendarDateKey(dateParam)
        ? dateParam
        : formatCalendarDateKey(new Date(), meta?.timezone || 'UTC')
      const [roster, agenda] = await Promise.all([
        fetchSessionDeckSwimmers(classId, sessionDate),
        fetchInstructorAgenda(sessionDate),
      ])
      setClassMeta(meta)
      setDateKey(sessionDate)
      setSwimmers(
        roster.filter((swimmer) => {
          if (!swimmer.slotIntervalMinutes || swimmer.slotAssignments.length === 0) return true
          return Boolean(swimmer.slotStartTime)
        }),
      )
      setSessionSlot(pickSessionForClass(agenda.sessions, classId))
      const attendance = await loadSessionAttendance(classId, sessionDate)
      setMarks(attendance.marks)
      setAttendanceWarning(attendance.warning)
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setLoading(false)
    }
  }, [classId, dateParam])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    setFitnessByChild(null)
    if (!classMeta || !dateKey || swimmers.length === 0) return
    let cancelled = false
    void fetchDeckFitness({
      classId,
      childIds: swimmers.map((swimmer) => swimmer.childId),
      dateKey,
      timeZone: classMeta.timezone,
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
  }, [classId, classMeta, dateKey, sessionSlot?.startTime, swimmers])

  useEffect(() => {
    setComplianceByKey(null)
    if (!dateKey || swimmers.length === 0) return
    let cancelled = false
    void fetchParentClassForms(swimmers.map((swimmer) => ({ childId: swimmer.childId, classId })), dateKey)
      .then((next) => {
        if (!cancelled) setComplianceByKey(next)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(formatAppError(err))
      })
    return () => {
      cancelled = true
    }
  }, [swimmers, classId, dateKey])

  const counts = useMemo(() => countAttendance(marks, swimmers.length), [marks, swimmers.length])

  const formPendingByChild = useMemo(() => {
    const pending = new Map<string, boolean>()
    for (const swimmer of swimmers) {
      const forms = complianceByKey?.get(formComplianceKey(swimmer.childId, classId)) ?? []
      pending.set(swimmer.childId, forms.some((form) => !form.signed && (form.isDailyBuds || form.isMandatoryForEnrollment)))
    }
    return pending
  }, [swimmers, complianceByKey, classId])

  async function setAttendance(childId: string, next: 'present' | 'absent') {
    if (!dateKey || !user?.id) return
    const previous = marks
    const optimistic = { ...marks, [childId]: next }
    setMarks(optimistic)
    replaceAttendanceMap(classId, dateKey, optimistic)
    try {
      await persistAttendanceMark({
        classId,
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
      replaceAttendanceMap(classId, dateKey, previous)
      setError(formatAppError(err))
    }
  }

  const timeLabel = sessionSlot
    ? formatTimeRange12h(sessionSlot.startTime, sessionSlot.endTime)
    : classMeta?.scheduleDetails?.trim() || 'Session time TBD'

  const locationLabel =
    sessionSlot?.location?.trim() ||
    sessionSlot?.locationDetail?.trim() ||
    classMeta?.location?.trim() ||
    'Location TBD'

  const poolTimeZone = classMeta?.timezone
  const dateHeading = dateKey && poolTimeZone ? calendarDayHeading(dateKey, poolTimeZone) : 'Today'

  const footerDateLabel = dateKey && poolTimeZone ? calendarMonthDayLabel(dateKey, poolTimeZone) : ''

  const presentPercent = swimmers.length === 0 ? 0 : Math.round((counts.present / swimmers.length) * 100)

  return (
    <InstructorShell
      activeTab="agenda"
      onNavigate={onNavigate}
      instructorName={user?.fullName ?? 'Coach'}
    >
      <div className="flex flex-col gap-4 px-margin-screen">
        <PageTopBar
          backLabel="Back"
          onBack={() =>
            goBack(
              instructorBackTarget(search, dateKey ? `${INSTRUCTOR_HOME_PATH}?date=${dateKey}` : INSTRUCTOR_HOME_PATH),
            )
          }
        />
        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">Loading deck…</p>
        ) : (
          <section aria-label="Session" className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">{classMeta?.name ?? 'Class session'}</h1>
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    instructorClassDetailPath(classId, {
                      date: dateKey ?? undefined,
                      from: 'deck',
                    }),
                  )
                }
                className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-cyan-800"
              >
                Class details
                <MaterialIcon name="arrow_forward" size={18} />
              </button>
            </div>
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1">
                <MaterialIcon name="calendar_today" size={16} className="text-cyan-700" />
                {dateHeading}
              </span>
              <span className="inline-flex items-center gap-1">
                <MaterialIcon name="schedule" size={16} className="text-cyan-700" />
                {timeLabel}
              </span>
              <span className="inline-flex items-center gap-1">
                <MaterialIcon name="pool" size={16} className="text-cyan-700" />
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
                  <p className="text-xs text-slate-500">Unmarked swimmers don't count toward attendance</p>
                </div>
                <div
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={presentPercent}
                  aria-label="Swimmers present"
                  className="mt-2 h-2 overflow-hidden rounded bg-slate-100"
                >
                  <div className="h-full bg-cyan-700" style={{ width: `${presentPercent}%` }} />
                </div>
              </div>
            ) : null}
          </section>
        )}

        {error ? (
          <div className="flex flex-col items-start gap-2">
            <AlertMessage>{error}</AlertMessage>
            <Button type="button" variant="secondary" onClick={() => void load()}>Retry loading deck</Button>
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
                  from: instructorSessionPath(classId, dateKey ?? undefined),
                }),
              )
            }
            onOpenSignedForm={(childId) => {
              const submissionId = fitnessByChild?.get(childId)?.submissionId
              if (!submissionId) return
              onNavigate(
                instructorSubmissionPath(submissionId, {
                  from: 'deck',
                  classId,
                  date: dateKey,
                }),
              )
            }}
            onMarkAttendance={(childId, mark) => void setAttendance(childId, mark)}
            onShare={() =>
              onNavigate(
                `${instructorShareClassPath(classId)}?from=${encodeURIComponent(
                  instructorSessionPath(classId, dateKey ?? undefined),
                )}`,
              )
            }
            onLogProgress={(childId) => onNavigate(instructorProgressLogPath({ childId, classId, date: dateKey }))}
          />
        ) : null}

        {!loading && swimmers.length > 0 ? (
          <footer className="flex items-center justify-center gap-1.5 pb-8 pt-2 text-xs text-slate-500">
            <MaterialIcon
              name={attendanceWarning ? 'cloud_off' : 'cloud_done'}
              size={16}
              className={attendanceWarning ? 'text-amber-600' : 'text-cyan-700'}
            />
            {attendanceWarning ?? `Attendance for ${footerDateLabel} is saved to the class.`}
          </footer>
        ) : null}
      </div>
    </InstructorShell>
  )
}
