import { useStudentWords } from '../../contexts/useStudentWords'
import { useMinuteClock } from '../../hooks/useMinuteClock'
import { TodayOpenings } from '../../components/parent/TodayOpenings'
import { LoadingSkeleton, SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { useEffect, useMemo, useState } from 'react'
import { fetchParentCourseOutlook, type ParentCourseOutlook } from '../../lib/api/budsClearance'
import type { FamilySession } from '../../lib/api/schedule'
import { sessionStatus, timeRange } from '../../lib/familySchedule'
import { clearSignedNotice, readSignedNotice, signedNoticeText } from '../../lib/questionnaireNotice'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import { ProfileAvatar, StatusBadge } from '../../components/ui'
import { ParentShell } from '../../components/navigation/ParentShell'
import { TodayChildCard, type TodayBudsState } from '../../components/parent/TodayChildCard'
import { ActionButton } from '../../components/ui/ActionButton'
import { RecordContextMenu } from '../../components/ui/RecordContextMenu'
import { ScheduleChangeNotices } from '../../components/parent/ScheduleChangeNotices'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { useParentSwimmers } from '../../hooks/useParentSwimmers'
import {
  parentBudsPath,
  parentEnrollPath,
  parentCreateSwimmerPath,
  parentEditSwimmerPath,
  parentSessionPath,
  parentSwimmerPath,
  PARENT_FORM_SIGNED_PARAM,
  PARENT_HOME_PATH,
} from '../../lib/appNavigation'
import { ageFromDateOfBirth, type SwimmerRosterEntry } from '../../lib/swimmers'
import { AgendaBackdrop } from '../../components/home/AgendaBackdrop'
import { Button, Card, MaterialIcon, Toast } from '../../components/ui'
import { OpenBookingCards } from '../../components/parent/OpenBookingCards'
import { useOpenRequests } from '../../components/parent/openRequests'

interface TodayHomeProps {
  onNavigate: (path: string) => void
}

interface TodaySession {
  swimmer: SwimmerRosterEntry
  outlook: ParentCourseOutlook & { today: FamilySession }
  location: string | null
  instructorName: string | null
}

/** A missing check-in only matters until its session ends. */
function needsCheckIn({ outlook }: TodaySession, now: Date): boolean {
  return outlook.status === 'MISSING' && !(outlook.sessionEndsAt && now.getTime() >= new Date(outlook.sessionEndsAt).getTime())
}

export function TodayHome({ onNavigate }: TodayHomeProps) {
  const words = useStudentWords()
  const { user } = useAuth()
  const { search, replace } = useAppPath()
  const parentId = user?.id
  const { swimmers, loading, error, refresh } = useParentSwimmers(parentId)
  const requests = useOpenRequests(parentId, swimmers)
  const [outlook, setOutlook] = useState<ParentCourseOutlook[]>([])
  const [outlookError, setOutlookError] = useState<string | null>(null)
  const [outlookSwimmers, setOutlookSwimmers] = useState<SwimmerRosterEntry[] | null>(null)
  const fromQuery = new URLSearchParams(search).get(PARENT_FORM_SIGNED_PARAM) === '1'
  const [toast, setToast] = useState<string | null>(() =>
    readSignedNotice() ?? (fromQuery ? signedNoticeText['check-in'] : null)
  )
  const [previousQuery, setPreviousQuery] = useState(fromQuery)
  if (previousQuery !== fromQuery) {
    setPreviousQuery(fromQuery)
    if (fromQuery) setToast(signedNoticeText['check-in'])
  }
  const [focusedChildId, setFocusedChildId] = useState<string | null>(null)

  useEffect(() => {
    clearSignedNotice()
    if (fromQuery) replace(PARENT_HOME_PATH)
  }, [fromQuery, replace])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2800)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (loading || error) return
    const enrollments = swimmers.flatMap((swimmer) =>
      swimmer.enrollments.flatMap((enrollment) =>
        enrollment.status === 'active' && enrollment.courseId
          ? [
              {
                childId: swimmer.id,
                courseId: enrollment.courseId,
                swimmerName: `${swimmer.firstName} ${swimmer.lastName}`.trim(),
              },
            ]
          : [],
      ),
    )
    let cancelled = false
    void (enrollments.length ? fetchParentCourseOutlook(enrollments) : Promise.resolve([]))
      .then((rows) => {
        if (cancelled) return
        setOutlook(rows)
        setOutlookError(null)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setOutlook([])
          setOutlookError(formatAppError(err))
        }
      })
      .finally(() => {
        if (!cancelled) setOutlookSwimmers(swimmers)
      })
    return () => {
      cancelled = true
    }
  }, [swimmers, loading, error])

  const openSession = (session: FamilySession) => onNavigate(parentSessionPath({ childId: session.child_id, courseId: session.class_id, date: session.base_date, start: session.base_start }))
  const greeting = useMemo(() => (user?.fullName || 'there').split(' ')[0] || 'there', [user?.fullName])

  const now = useMinuteClock()
  const todaySessions = useMemo(() => {
    const sessions: TodaySession[] = []
    for (const swimmer of swimmers) {
      for (const row of outlook) {
        if (row.childId !== swimmer.id || !row.meetsToday || !row.today) continue
        const enrollment = swimmer.enrollments.find(e => e.courseId === row.courseId && e.status === 'active')
        if (!enrollment) continue
        sessions.push({
          swimmer,
          outlook: { ...row, today: row.today },
          location: row.today.place ?? enrollment.location,
          instructorName: enrollment.instructorName,
        })
      }
    }
    sessions.sort((a, b) => {
      const aMissing = needsCheckIn(a, now) ? 0 : 1
      const bMissing = needsCheckIn(b, now) ? 0 : 1
      if (aMissing !== bMissing) return aMissing - bMissing
      return (a.outlook.sessionStartsAt ?? '').localeCompare(b.outlook.sessionStartsAt ?? '')
    })
    return sessions
  }, [now, outlook, swimmers])

  const cancelledToday = outlook.filter(row => row.today?.cancelled && (!focusedChildId || row.childId === focusedChildId)
    && swimmers.some(swimmer => swimmer.id === row.childId))

  const otherChildren = useMemo(() => {
    const todayIds = new Set(todaySessions.map((session) => session.swimmer.id))
    return swimmers
      .filter((swimmer) => !todayIds.has(swimmer.id))
      .map((swimmer) => {
        const upcoming = outlook
          .filter((row) => row.childId === swimmer.id && !row.meetsToday && row.nextLabel)
          .sort((a, b) => (a.nextStartsAt ?? '').localeCompare(b.nextStartsAt ?? ''))
        return {
          swimmer,
          nextStartsAt: upcoming[0]?.nextStartsAt,
          nextLabel: upcoming[0]?.nextLabel ?? null,
          courseName: upcoming[0]?.courseName ?? null,
          next: upcoming[0]?.next ?? null,
        }
      })
      .sort((a,b) => (a.nextStartsAt ?? '9999').localeCompare(b.nextStartsAt ?? '9999'))
  }, [outlook, swimmers, todaySessions])

  const day = now.toDateString()
  const [loadedDay, setLoadedDay] = useState(day)
  useEffect(() => {
    if (loadedDay === day) return
    setLoadedDay(day)
    void refresh()
  }, [day, loadedDay, refresh])
  const salutation = useMemo(() => {
    const hour = now.getHours()
    if (hour < 12) return 'Good morning'
    if (hour < 17) return 'Good afternoon'
    return 'Good evening'
  }, [now])
  const focusedStudent = swimmers.find(swimmer => swimmer.id === focusedChildId) ?? (swimmers.length === 1 ? swimmers[0] : null)
  const unenrolledStudent = focusedStudent && !focusedStudent.enrollments.some(enrollment => enrollment.status !== 'inactive')
    && !requests?.some(row => row.children.includes(focusedStudent.id)) ? focusedStudent : null
  const visibleSessions = focusedChildId
    ? todaySessions.filter((session) => session.swimmer.id === focusedChildId)
    : todaySessions
  const visibleOthers = focusedChildId
    ? otherChildren.filter(({ swimmer }) => swimmer.id === focusedChildId)
    : otherChildren
  const pendingForms = todaySessions.filter((session) => needsCheckIn(session, now)).length

  const pageLoading = loading || (!error && (outlookSwimmers === null || !requests))
  const pageError = error ?? outlookError

  return (
    <ParentShell wideContent activePath={PARENT_HOME_PATH} onNavigate={onNavigate}>
      <div className="flex flex-col gap-6 pb-8 pt-5">
        <section className="relative overflow-hidden rounded-2xl bg-primary p-4 text-white shadow-sm sm:p-5">
          <AgendaBackdrop />
          <div className="relative z-10 min-w-0">
            <h2 className="break-words text-lg font-bold tracking-tight text-white">{salutation}, {greeting}</h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs tabular-nums text-white/75">
              <span className="font-semibold text-[#67E8F9]">{now.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</span>
              <span><strong className="text-white">{pageLoading || pageError ? '—' : todaySessions.length}</strong> {todaySessions.length === 1 ? 'Session' : 'Sessions'} today</span>
              <span className={!pageLoading && !pageError && pendingForms > 0 ? 'font-semibold text-[#FDBA74]' : ''}>
                <strong>{pageLoading || pageError ? '—' : pendingForms}</strong> {pendingForms === 1 ? 'check-in' : 'check-ins'} to do
              </span>
            </div>
          </div>
        </section>

        {pageLoading ? null : <OpenBookingCards rows={requests} childId={focusedChildId} onNavigate={onNavigate} />}

        {(loading || swimmers.length > 0) ? (
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-2.5 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label={`Filter by ${words.one}`}>
            {loading && swimmers.length === 0 && <LoadingSkeleton label={`Loading ${words.many}`}>
              <div className="flex gap-2">
                <div className="h-11 w-20 rounded-full bg-aqua-mist" />
                <div className="h-11 w-20 rounded-full bg-aqua-mist" />
              </div>
            </LoadingSkeleton>}
            {swimmers.map((swimmer) => {
              const selected = focusedChildId === swimmer.id
              const session = todaySessions.find((row) => row.swimmer.id === swimmer.id)
              const needsForm = !pageLoading && !pageError && session != null && needsCheckIn(session, now)
              return (
                <button
                  key={swimmer.id}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`${swimmer.firstName || words.One}${needsForm ? ", check-in needed" : !pageLoading && !pageError && session ? ", session today" : ""}`}
                  className={`interactive-card flex min-h-11 shrink-0 border-0 items-center gap-2 rounded-full px-3.5 py-2 transition-colors focus-visible:ring-inset focus-visible:ring-offset-0 focus-visible:ring-pool-cerulean ${
                    selected
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-lowest text-on-surface-variant'
                  }`}
                  onClick={() => setFocusedChildId(selected ? null : swimmer.id)}
                >
                  <ProfileAvatar firstName={swimmer.firstName} lastName={swimmer.lastName} avatarUrl={swimmer.avatarUrl} size="xs" />
                  <span className="text-label-md font-bold">{swimmer.firstName.trim() || words.One}</span>
                  <span
                    aria-hidden="true"
                    className={`size-2 rounded-full ${
                      needsForm ? 'animate-pulse bg-tertiary-container' : !pageLoading && !pageError && session ? 'bg-secondary' : 'bg-outline-variant'
                    }`}
                  />
                </button>
              )
            })}
            </div>
            <button
              type="button"
              aria-label={`Add ${words.one}`}
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-fixed text-primary hover:bg-secondary-fixed focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              onClick={() => onNavigate(parentCreateSwimmerPath(PARENT_HOME_PATH))}
            >
              <MaterialIcon name="add" size={20} />
            </button>
          </div>
        ) : null}

        {pageLoading ? <SkeletonCards label="Checking today’s Sessions" count={Math.min(3, Math.max(1, swimmers.length || 2))} />
          : pageError ? <div role="alert" className="grid justify-items-start gap-2 rounded-xl bg-red-50 px-3 py-3 text-sm text-red-800"><p>{parentErrorMessage(pageError)}</p><Button variant="secondary" size="sm" onClick={() => void refresh()}>Try again</Button></div>
          : swimmers.length === 0 ? (
          <Card className="items-center gap-3 text-center">
            <div className="flex size-14 items-center justify-center rounded-full bg-primary-fixed/50 text-primary">
              <MaterialIcon name="person_add" size={28} />
            </div>
            <div>
              <h3 className="text-headline-sm text-on-surface">Welcome! Who is taking the course?</h3>
              <p className="mx-auto mt-1 max-w-xs text-body-sm text-on-surface-variant">
                Add yourself or a family member to get started.
              </p>
            </div>
            <Button type="button" className="rounded-lg" onClick={() => onNavigate(parentCreateSwimmerPath(PARENT_HOME_PATH))}>
              <MaterialIcon name="add_circle" size={18} />
              Add {words.one}
            </Button>
            <Button type="button" variant="secondary" className="rounded-lg" onClick={() => onNavigate(parentEnrollPath({ from: PARENT_HOME_PATH }))}>
              <MaterialIcon name="search" size={18} />
              Find a course or enter a code
            </Button>
          </Card>
        ) : unenrolledStudent ? (
          <Card className="gap-3">
            <MaterialIcon name="explore" size={28} className="text-primary" />
            <h3 className="text-headline-sm font-semibold">Find a course for {unenrolledStudent.firstName}</h3>
            <Button
              size="md"
              className="w-full bg-primary! text-on-primary! hover:bg-primary-hover! sm:w-auto"
              leadingIcon={<MaterialIcon name="search" size={19} />}
              onClick={() => onNavigate(parentEnrollPath({ childId: unenrolledStudent.id, from: PARENT_HOME_PATH }))}
            >
              Find a course
            </Button>
          </Card>
        ) : (
          <>
            <section className="flex flex-col gap-3" aria-label="Today's sessions">
              <h3 className="text-headline-sm text-on-surface">Today&apos;s sessions</h3>
              {visibleSessions.length === 0 && cancelledToday.length === 0 ? (
                <p className="text-body-sm text-on-surface-variant">Nothing scheduled today.</p>
              ) : visibleSessions.length > 0 && (
                <ul className="stagger flat-grid grid grid-cols-1 items-start gap-x-10 lg:grid-cols-2">
                  {visibleSessions.map((session) => {
                    const buds: TodayBudsState | null =
                      session.outlook.templateId && session.outlook.status
                        ? {
                            status: session.outlook.status,
                            clearanceTimeLabel: session.outlook.clearanceTimeLabel,
                            reasons: session.outlook.reasons,
                          }
                        : null
                    const student = session.swimmer
                    const status = sessionStatus(session.outlook.today, now.getTime())
                    const fullName = `${student.firstName} ${student.lastName}`.trim()
                    const openProfile = () => onNavigate(parentSwimmerPath(student.id, { from: PARENT_HOME_PATH }))
                    const editProfile = () => onNavigate(parentEditSwimmerPath(student.id))
                    return (
                      <RecordContextMenu key={student.id + session.outlook.courseId} label={fullName} actions={[
                        { label: `View ${words.one}`, icon: 'person', onSelect: openProfile },
                        { label: 'Edit profile', icon: 'edit', onSelect: editProfile },
                      ]}>{handlers => <li {...handlers} className="min-w-0">
                        {status && status.label !== 'Finished' && <p className="mb-1 flex flex-wrap items-center gap-2 text-sm text-on-surface-variant"><StatusBadge tone={status.tone}>{status.label}</StatusBadge>{session.outlook.today.note}</p>}
                        <TodayChildCard
                          child={{
                            id: session.swimmer.id,
                            firstName: session.swimmer.firstName,
                            lastName: session.swimmer.lastName,
                            age: ageFromDateOfBirth(session.swimmer.dateOfBirth),
                            avatarUrl: session.swimmer.avatarUrl,
                          }}
                          todaySession={{
                            courseId: session.outlook.courseId,
                            courseName: session.outlook.courseName,
                            location: session.location,
                            instructorName: session.instructorName,
                            startLabel: session.outlook.sessionTimeLabel ?? 'Time not set',
                            endLabel: session.outlook.sessionEndLabel,
                            startsAt: session.outlook.sessionStartsAt ?? '',
                            endsAt: session.outlook.sessionEndsAt,
                          }}
                          budsSubmission={buds}
                          onOpenChild={openProfile}
                          onEditChild={editProfile}
                          onOpenCourse={() =>
                            openSession(session.outlook.today)
                          }
                          onUpdateForm={session.outlook.templateId ? () => onNavigate(
                            parentBudsPath(session.swimmer.id, session.outlook.courseId, session.outlook.templateId!),
                          ) : undefined}
                          onCompleteForm={() => {
                            if (!session.outlook.templateId) return
                            onNavigate(
                              parentBudsPath(session.swimmer.id, session.outlook.courseId, session.outlook.templateId),
                            )
                          }}
                        />
                      </li>}</RecordContextMenu>
                    )
                  })}
                </ul>
              )}
              {cancelledToday.length > 0 && <ul className="flat-list">{cancelledToday.map(({ childId, courseId, courseName, today }) => <li key={childId + courseId}>
                <button type="button" className="interactive-card flex min-h-11 w-full items-center gap-3 rounded-lg text-left text-sm" onClick={() => openSession(today!)}>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2"><span className="font-semibold line-through">{timeRange(today!)}</span><StatusBadge tone="danger">Cancelled</StatusBadge></span>
                    <span className="block break-words text-on-surface-variant">{[today!.student, courseName, today!.note].filter(Boolean).join(' · ')}</span>
                  </span>
                  <MaterialIcon name="chevron_right" size={20} className="shrink-0 text-outline" />
                </button>
              </li>)}</ul>}
            </section>

            {visibleOthers.length > 0 ? (
              <section className="flex flex-col gap-3" aria-label="Upcoming sessions">
                <h3 className="text-headline-sm text-on-surface">Coming up</h3>
                <ul className="stagger flat-grid grid grid-cols-1 gap-x-10 lg:grid-cols-2">
                  {visibleOthers.map(({ swimmer, nextLabel, courseName, next }) => {
                    const fullName = `${swimmer.firstName} ${swimmer.lastName}`.trim()
                    const openProfile = () => onNavigate(parentSwimmerPath(swimmer.id, { from: PARENT_HOME_PATH }))
                    const editProfile = () => onNavigate(parentEditSwimmerPath(swimmer.id))
                    return (
                      <RecordContextMenu key={swimmer.id} label={fullName} actions={[
                        { label: `View ${words.one}`, icon: 'person', onSelect: openProfile },
                        { label: 'Edit profile', icon: 'edit', onSelect: editProfile },
                      ]}>{handlers => <li className="flex min-w-0 flex-wrap items-center gap-1">
                        <button
                          type="button"
                          {...handlers}
                          onClick={openProfile}
                          className="interactive-card flex min-w-0 flex-1 basis-36 items-center gap-3 rounded-lg text-left"
                        >
                          <ProfileAvatar firstName={swimmer.firstName} lastName={swimmer.lastName} avatarUrl={swimmer.avatarUrl} />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-label-lg text-on-surface">
                                {swimmer.firstName} {swimmer.lastName}
                              </p>
                            </div>
                            {!next && <p className="truncate text-body-sm text-on-surface-variant">
                              {nextLabel
                                ? `Next: ${[courseName, nextLabel].filter(Boolean).join(' · ')}`
                                : 'No upcoming Session'}
                            </p>}
                          </div>
                          <MaterialIcon name="chevron_right" size={20} className="shrink-0 text-outline" />
                        </button>
                        {next && nextLabel && (
                          <ActionButton variant="secondary" size="sm" className="w-full whitespace-normal order-last"
                            onClick={() => openSession(next)}>
                            {[courseName, nextLabel].filter(Boolean).join(' · ')}
                          </ActionButton>
                        )}
                        <ActionButton variant="ghost" size="sm" aria-label={`Edit ${fullName}’s profile`} onClick={editProfile}>Edit profile</ActionButton>
                      </li>}</RecordContextMenu>
                    )
                  })}
                </ul>
              </section>
            ) : null}
          </>
        )}
        {!pageLoading && !pageError && parentId && swimmers.length > 0 && (
          <TodayOpenings key={parentId} parentId={parentId} students={swimmers}
            focusedId={focusedChildId} navigate={onNavigate} />
        )}
        {!pageLoading && <ScheduleChangeNotices onNavigate={onNavigate} unreadOnly />}
      </div>

      <Toast message={toast} />
    </ParentShell>
  )
}
