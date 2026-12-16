import { LoadingSkeleton, SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { useEffect, useMemo, useState } from 'react'
import { fetchParentCourseOutlook, type ParentCourseOutlook } from '../../lib/api/budsClearance'
import { consumeQuestionnaireSigned } from '../../lib/questionnaireNotice'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import { ProfileAvatar } from '../../components/ui'
import { ParentShell } from '../../components/navigation/ParentShell'
import { TodayChildCard, type TodayBudsState } from '../../components/parent/TodayChildCard'
import { ScheduleChangeNotices } from '../../components/parent/ScheduleChangeNotices'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { useParentSwimmers } from '../../hooks/useParentSwimmers'
import {
  parentBudsPath,
  parentEnrollPath,
  parentCreateSwimmerPath,
  parentSwimmerCoursePath,
  parentSwimmerPath,
  PARENT_FORM_SIGNED_PARAM,
  PARENT_HOME_PATH,
} from '../../lib/appNavigation'
import { ageFromDateOfBirth, type SwimmerRosterEntry } from '../../lib/swimmers'
import { DriftWaves } from '../../components/graphics/DriftWaves'
import { Button, Card, MaterialIcon } from '../../components/ui'

interface TodayHomeProps {
  onNavigate: (path: string) => void
}

interface TodaySession {
  swimmer: SwimmerRosterEntry
  outlook: ParentCourseOutlook
  location: string | null
  instructorName: string | null
}

export function TodayHome({ onNavigate }: TodayHomeProps) {
  const { user } = useAuth()
  const { search, replace } = useAppPath()
  const parentId = user?.id
  const { swimmers, loading, error } = useParentSwimmers(parentId)
  const [outlook, setOutlook] = useState<ParentCourseOutlook[]>([])
  const [outlookError, setOutlookError] = useState<string | null>(null)
  const [outlookSwimmers, setOutlookSwimmers] = useState<SwimmerRosterEntry[] | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [focusedChildId, setFocusedChildId] = useState<string | null>(null)

  useEffect(() => {
    const fromQuery = new URLSearchParams(search).get(PARENT_FORM_SIGNED_PARAM) === '1'
    const fromStore = consumeQuestionnaireSigned()
    if (!fromQuery && !fromStore) return
    setToast('Daily check-in saved.')
    if (fromQuery) replace(PARENT_HOME_PATH)
  }, [search, replace])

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
    if (enrollments.length === 0) {
      setOutlook([])
      setOutlookError(null)
      setOutlookSwimmers(swimmers)
      return
    }
    let cancelled = false
    void fetchParentCourseOutlook(enrollments)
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

  const greeting = useMemo(() => (user?.fullName || 'there').split(' ')[0] || 'there', [user?.fullName])

  const todaySessions = useMemo(() => {
    const sessions: TodaySession[] = []
    for (const swimmer of swimmers) {
      const todays = outlook
        .filter((row) => row.childId === swimmer.id && row.meetsToday && row.sessionStartsAt)
        .sort((a, b) => (a.sessionStartsAt ?? '').localeCompare(b.sessionStartsAt ?? ''))
      const nextUp = todays[0]
      if (!nextUp) continue
      const enrollment = swimmer.enrollments.find((row) => row.courseId === nextUp.courseId)
      sessions.push({
        swimmer,
        outlook: nextUp,
        location: enrollment?.location ?? null,
        instructorName: enrollment?.instructorName ?? null,
      })
    }
    sessions.sort((a, b) => {
      const aMissing = a.outlook.status === 'MISSING' ? 0 : 1
      const bMissing = b.outlook.status === 'MISSING' ? 0 : 1
      if (aMissing !== bMissing) return aMissing - bMissing
      return (a.outlook.sessionStartsAt ?? '').localeCompare(b.outlook.sessionStartsAt ?? '')
    })
    return sessions
  }, [outlook, swimmers])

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
          nextLabel: upcoming[0]?.nextLabel ?? null,
          courseName: upcoming[0]?.courseName ?? null,
        }
      })
  }, [outlook, swimmers, todaySessions])

  const salutation = useMemo(() => {
    const hour = new Date().getHours()
    if (hour < 12) return 'Good morning'
    if (hour < 17) return 'Good afternoon'
    return 'Good evening'
  }, [])
  const courseCount = useMemo(() => {
    const ids = new Set<string>()
    for (const swimmer of swimmers) {
      for (const enrollment of swimmer.enrollments) {
        if (enrollment.courseId && enrollment.status !== 'inactive') ids.add(enrollment.courseId)
      }
    }
    return ids.size
  }, [swimmers])
  const focusedStudent = swimmers.find(swimmer => swimmer.id === focusedChildId) ?? (swimmers.length === 1 ? swimmers[0] : null)
  const unenrolledStudent = focusedStudent && !focusedStudent.enrollments.some(enrollment => enrollment.status !== 'inactive')
    ? focusedStudent : null
  const visibleSessions = focusedChildId
    ? todaySessions.filter((session) => session.swimmer.id === focusedChildId)
    : todaySessions
  const visibleOthers = focusedChildId
    ? otherChildren.filter(({ swimmer }) => swimmer.id === focusedChildId)
    : otherChildren
  const pendingForms = todaySessions.filter((session) => session.outlook.status === 'MISSING').length

  const pageLoading = loading || (!error && outlookSwimmers !== swimmers)
  const pageError = error ?? outlookError

  return (
    <ParentShell activePath={PARENT_HOME_PATH} onNavigate={onNavigate}>
      <div className="flex flex-col gap-stack-loose pb-8 pt-2">
        <section className="relative overflow-hidden rounded-2xl bg-surface-container-lowest p-card-padding shadow-sm">
          <div
            className="pointer-events-none absolute -right-12 -top-12 size-44 rounded-full bg-primary-fixed/20 blur-2xl"
            aria-hidden
          />
          <DriftWaves align="end" />
          <div className="relative z-10 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1 truncate text-label-sm text-primary">
                <MaterialIcon name="event" size={16} className="shrink-0" />
                <span className="truncate">Family home</span>
              </span>
              {!pageLoading && !pageError && todaySessions.length > 0 ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-secondary-fixed/50 px-2.5 py-0.5 text-label-sm font-semibold text-on-secondary-fixed-variant">
                  <span className="size-1.5 animate-pulse rounded-full bg-secondary" aria-hidden />
                  Today&apos;s sessions
                </span>
              ) : null}
            </div>
            <h2 className="mt-0.5 text-headline-lg-mobile tracking-tight text-on-surface">
              {salutation}, {greeting}
            </h2>
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-surface-container-low/70 p-2.5 pt-3">
              <WelcomeMetric icon="class" label="Courses" value={loading || error ? null : courseCount} />
              <div className="h-6 w-px bg-outline-variant/30" aria-hidden />
              <WelcomeMetric icon="groups" label="Students" value={loading || error ? null : swimmers.length} variant="fixed" />
              <div className="h-6 w-px bg-outline-variant/30" aria-hidden />
              <WelcomeMetric icon="assignment_late" label="Forms" value={pageLoading || pageError ? null : pendingForms} variant="alert" />
            </div>
          </div>
        </section>

        <ScheduleChangeNotices onNavigate={onNavigate} unreadOnly />

        {(loading || swimmers.length > 0) ? (
          <div className="-mt-2 flex min-w-0 items-center gap-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-2.5 overflow-x-auto py-1" role="group" aria-label="Filter by child">
            {loading && swimmers.length === 0 && <LoadingSkeleton label="Loading children">
              <div className="flex gap-2">
                <div className="h-9 w-20 rounded-lg bg-aqua-mist" />
                <div className="h-9 w-20 rounded-lg bg-aqua-mist" />
              </div>
            </LoadingSkeleton>}
            {swimmers.map((swimmer) => {
              const selected = focusedChildId === swimmer.id
              const session = todaySessions.find((row) => row.swimmer.id === swimmer.id)
              const needsForm = !pageLoading && !pageError && session?.outlook.status === 'MISSING'
              return (
                <button
                  key={swimmer.id}
                  type="button"
                  aria-pressed={selected}
                  className={`interactive-card flex shrink-0 border-0 items-center gap-2 rounded-full px-3.5 py-2 transition-colors focus-visible:ring-inset focus-visible:ring-offset-0 focus-visible:ring-pool-cerulean ${
                    selected
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-lowest text-on-surface-variant'
                  }`}
                  onClick={() => setFocusedChildId(selected ? null : swimmer.id)}
                >
                  <ProfileAvatar firstName={swimmer.firstName} lastName={swimmer.lastName} size="xs" />
                  <span className="text-label-md font-bold">{swimmer.firstName.trim() || 'Student'}</span>
                  <span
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
              aria-label="Add a child"
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-fixed text-primary hover:bg-secondary-fixed focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              onClick={() => onNavigate(parentCreateSwimmerPath(PARENT_HOME_PATH))}
            >
              <MaterialIcon name="add" size={20} />
            </button>
          </div>
        ) : null}

        {pageLoading ? <SkeletonCards label="Checking today’s Sessions" count={Math.min(3, Math.max(1, swimmers.length || 2))} />
          : pageError ? <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{parentErrorMessage(pageError)}</p>
          : swimmers.length === 0 ? (
          <Card variant="outline" className="items-center gap-3 rounded-3xl border-0 bg-surface-container-lowest py-8 text-center">
            <div className="flex size-14 items-center justify-center rounded-full bg-primary-fixed/50 text-primary">
              <MaterialIcon name="person_add" size={28} />
            </div>
            <div>
              <h3 className="text-headline-sm text-on-surface">No students yet</h3>
              <p className="mx-auto mt-1 max-w-xs text-body-sm text-on-surface-variant">
                Add your child’s profile now. You can join a course whenever you have a course code.
              </p>
            </div>
            <Button type="button" className="rounded-full" onClick={() => onNavigate(parentCreateSwimmerPath(PARENT_HOME_PATH))}>
              <MaterialIcon name="add_circle" size={18} />
              Add child profile
            </Button>
          </Card>
        ) : unenrolledStudent ? (
          <Card variant="outline" className="gap-3 rounded-2xl border-0 bg-surface-container-lowest p-4">
            <MaterialIcon name="explore" size={28} className="text-primary" />
            <h3 className="text-headline-sm font-semibold">Find a course for {unenrolledStudent.firstName}</h3>
            <p className="text-body-sm text-on-surface-variant">Explore instructors and their teaching locations, or join with a course code.</p>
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
              {visibleSessions.length === 0 ? (
                <Card variant="outline" className="items-center gap-2 rounded-3xl border-0 bg-surface-container-lowest py-6 text-center">
                  <MaterialIcon name="event_available" size={28} className="text-primary" />
                  <p className="text-body-sm text-on-surface-variant">No session on the schedule today.</p>
                </Card>
              ) : (
                <ul className="grid grid-cols-1 items-start gap-stack-base lg:grid-cols-2">
                  {visibleSessions.map((session) => {
                    const buds: TodayBudsState | null =
                      session.outlook.templateId && session.outlook.status
                        ? {
                            status: session.outlook.status,
                            clearanceTimeLabel: session.outlook.clearanceTimeLabel,
                            reasons: session.outlook.reasons,
                          }
                        : null
                    return (
                      <li key={session.swimmer.id} className="min-w-0">
                        <TodayChildCard
                          child={{
                            id: session.swimmer.id,
                            firstName: session.swimmer.firstName,
                            lastName: session.swimmer.lastName,
                            age: ageFromDateOfBirth(session.swimmer.dateOfBirth),
                          }}
                          todaySession={{
                            courseId: session.outlook.courseId,
                            courseName: session.outlook.courseName,
                            location: session.location,
                            instructorName: session.instructorName,
                            startLabel: session.outlook.sessionTimeLabel ?? 'Time not set',
                            endLabel: session.outlook.sessionEndLabel,
                            startsAt: session.outlook.sessionStartsAt ?? '',
                          }}
                          budsSubmission={buds}
                          onOpenChild={() =>
                            onNavigate(parentSwimmerPath(session.swimmer.id, { from: PARENT_HOME_PATH }))
                          }
                          onOpenCourse={() =>
                            onNavigate(
                              parentSwimmerCoursePath(session.swimmer.id, session.outlook.courseId, {
                                from: PARENT_HOME_PATH,
                              }),
                            )
                          }
                          onCompleteForm={() => {
                            if (!session.outlook.templateId) return
                            onNavigate(
                              parentBudsPath(session.swimmer.id, session.outlook.courseId, session.outlook.templateId),
                            )
                          }}
                        />
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>

            {visibleOthers.length > 0 ? (
              <section className="flex flex-col gap-3" aria-label="Upcoming and other children">
                <h3 className="text-headline-sm text-on-surface">Upcoming &amp; other children</h3>
                <ul className="grid grid-cols-1 gap-stack-base lg:grid-cols-2">
                  {visibleOthers.map(({ swimmer, nextLabel, courseName }) => {
                    const age = ageFromDateOfBirth(swimmer.dateOfBirth)
                    return (
                      <li key={swimmer.id}>
                        <button
                          type="button"
                          onClick={() => onNavigate(parentSwimmerPath(swimmer.id, { from: PARENT_HOME_PATH }))}
                          className="interactive-card flex w-full min-w-0 items-center gap-3 rounded-3xl border-0 bg-surface-container-lowest p-4 text-left shadow-sm"
                        >
                          <ProfileAvatar firstName={swimmer.firstName} lastName={swimmer.lastName} />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-label-lg text-on-surface">
                                {swimmer.firstName} {swimmer.lastName}
                              </p>
                              <span className="rounded-full bg-surface-container-high px-2 py-0.5 text-label-sm text-on-surface-variant">
                                No session today
                              </span>
                            </div>
                            <p className="truncate text-body-sm text-on-surface-variant">
                              {nextLabel
                                ? `Next: ${[courseName, nextLabel].filter(Boolean).join(' · ')}`
                                : age != null
                                  ? `${age} years old · No upcoming session`
                                  : 'No upcoming session'}
                            </p>
                          </div>
                          <MaterialIcon name="chevron_right" size={20} className="shrink-0 text-outline" />
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ) : null}
          </>
        )}
      </div>

      {toast ? (
        <div
          className="pointer-events-none fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-on-surface/95 px-4 py-2.5 text-label-sm font-semibold text-surface-container-lowest shadow-lg backdrop-blur md:bottom-8"
          role="status"
        >
          <MaterialIcon name="check_circle" size={16} className="text-secondary-container" filled />
          {toast}
        </div>
      ) : null}
    </ParentShell>
  )
}

function WelcomeMetric({
  icon,
  label,
  value,
  variant = 'default',
}: {
  icon: string
  label: string
  value: number | null
  variant?: 'default' | 'fixed' | 'alert'
}) {
  const iconWrap =
    value === null ? 'bg-aqua-mist text-ocean-navy' : variant === 'fixed'
      ? 'bg-primary-fixed text-on-primary-fixed-variant'
      : variant === 'alert'
        ? 'bg-tertiary-fixed text-tertiary'
        : 'bg-primary/10 text-primary'
  const valueClass = variant === 'alert' && value !== null && value > 0 ? 'text-tertiary' : 'text-on-surface'

  return (
    <div className="flex flex-1 items-center gap-2 pl-1">
      <div className={`flex size-8 items-center justify-center rounded-full ${iconWrap}`}>
        <MaterialIcon name={icon} size={18} />
      </div>
      <div className="flex flex-col leading-none">
        <span className={`text-headline-sm ${valueClass}`}>{value ?? '—'}</span>
        <span className="text-label-sm text-on-surface-variant">{label}</span>
      </div>
    </div>
  )
}
