import { scheduleRequest } from '../../lib/scheduleRequest'
import { SkeletonCards, SkeletonLine } from '../../components/ui/LoadingSkeleton'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchProgressLogsForChild, type ProgressLog } from '../../lib/api/progressLogs'
import { fetchCheersForLogs, setProgressCheer, type ProgressCheerState } from '../../lib/api/progressCheers'
import { fetchParentCourseForms, formComplianceKey } from '../../lib/api/forms'
import type { ParentCourseForm } from '../../types/questionnaire'
import { fetchParentSwimmers } from '../../lib/api/swimmers'
import { ageFromDateOfBirth, formatDateOfBirth, swimmerHasActiveCourse, type SwimmerRosterEntry } from '../../lib/swimmers'
import { formatSeasonRangeLabel, parentEnrollmentTimeLabel } from '../../lib/courseSchedule'
import { accentForCourse } from '../../lib/courseAccent'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import {
  parentBackTarget,
  parentDocumentHistoryPath,
  parentEditSwimmerPath,
  parentEnrollPath,
  parentQuestionnairePath,
  parentSwimmerCoursePath,
  parentSwimmerPath,
  PARENT_SWIMMERS_PATH,
  PARENT_HOME_PATH,
} from '../../lib/appNavigation'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { ProgressTimeline } from '../../components/progress/ProgressTimeline'
import { HealthNotesCard } from '../../components/common/HealthNotesCard'
import { CourseOverviewCard } from '../../components/home/CourseOverviewCard'
import { ScheduleChangeNotices } from '../../components/parent/ScheduleChangeNotices'
import { ParentShell } from '../../components/navigation/ParentShell'
import { Badge, Button, MaterialIcon, ProfileAvatar, StatusBadge, Toast } from '../../components/ui'
import { cn } from '../../lib/cn'
import { OpenBookingCards } from '../../components/parent/OpenBookingCards'
import { clearSignedNotice, readSignedNotice } from '../../lib/questionnaireNotice'

type HubTab = 'activity' | 'courses' | 'waivers'

interface SwimmerDetailProps {
  childId: string
  onNavigate: (path: string) => void
}

export function SwimmerDetail({ childId, onNavigate }: SwimmerDetailProps) {
  const { search, goBack, replace } = useAppPath()
  const { user } = useAuth()
  const parentId = user?.id
  const backTarget = useMemo(() => parentBackTarget(search, PARENT_SWIMMERS_PATH), [search])

  const requestedTab = new URLSearchParams(search).get('tab')
  const tab: HubTab = requestedTab === 'courses' || requestedTab === 'waivers' ? requestedTab : 'activity'
  const setTab = (tab: HubTab) => replace(parentSwimmerPath(childId, { tab, from: backTarget }))
  const [swimmer, setSwimmer] = useState<SwimmerRosterEntry | null>(null)
  const [logs, setLogs] = useState<ProgressLog[]>([])
  const [cheers, setCheers] = useState<Map<string, ProgressCheerState>>(new Map())
  const [courseForms, setCourseForms] = useState<Map<string, ParentCourseForm[]>>(new Map())
  const [cheerBusyId, setCheerBusyId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!parentId) return
    setLoading(true)
    setError(null)
    try {
      const swimmers = await fetchParentSwimmers(parentId)
      const match = swimmers.find((row) => row.id === childId) ?? null
      setSwimmer(match)
      const courseIds = (match?.enrollments ?? []).flatMap((row) => (row.courseId ? [row.courseId] : []))
      const [rows, assigned] = await Promise.all([
        fetchProgressLogsForChild(childId),
        courseIds.length > 0
          ? fetchParentCourseForms(courseIds.map((courseId) => ({ childId, courseId })))
          : Promise.resolve(new Map<string, ParentCourseForm[]>()),
      ])
      setLogs(rows)
      setCourseForms(assigned)
      setCheers(await fetchCheersForLogs(rows.map((row) => row.id), parentId))
    } catch (err) {
      setError(formatAppError(err))
      setLogs([])
    } finally {
      setLoading(false)
    }
  }, [childId, parentId])

  useEffect(() => scheduleRequest(load), [load])

  async function toggleCheer(logId: string) {
    if (!parentId || cheerBusyId) return
    const current = cheers.get(logId) ?? { count: 0, cheeredByMe: false }
    const nextCheered = !current.cheeredByMe
    setCheerBusyId(logId)
    setCheers((prev) => {
      const copy = new Map(prev)
      copy.set(logId, {
        count: Math.max(0, current.count + (nextCheered ? 1 : -1)),
        cheeredByMe: nextCheered,
      })
      return copy
    })
    try {
      await setProgressCheer(logId, parentId, nextCheered)
    } catch (err) {
      setCheers((prev) => {
        const copy = new Map(prev)
        copy.set(logId, current)
        return copy
      })
      setError(formatAppError(err))
    } finally {
      setCheerBusyId(null)
    }
  }

  const age = swimmer ? ageFromDateOfBirth(swimmer.dateOfBirth) : null
  const fullName = swimmer ? `${swimmer.firstName} ${swimmer.lastName}`.trim() : 'Student'
  const enrolled = swimmer ? swimmerHasActiveCourse(swimmer) : false
  const [toast, setToast] = useState<string | null>(() => readSignedNotice())
  useEffect(() => {
    clearSignedNotice()
    const timer = window.setTimeout(() => setToast(null), 2800)
    return () => window.clearTimeout(timer)
  }, [])
  const courses = swimmer?.enrollments.filter((row) => row.courseId && row.status !== 'inactive') ?? []
  const pendingEnrollment = !enrolled && courses.length > 0
  const courseFormGroups = courses.map((course) => ({
    course,
    forms: (courseForms.get(formComplianceKey(childId, course.courseId!)) ?? []).filter((form) => !form.isDailyBuds),
  }))
  const pendingFormGroups = courseFormGroups
    .map((group) => ({ ...group, forms: group.forms.filter((form) => !form.signed) }))
    .filter((group) => group.forms.length > 0)
  const pendingCount = pendingFormGroups.reduce((count, group) => count + group.forms.length, 0)
  const hasCourseForms = courseFormGroups.some((group) => group.forms.length > 0)

  const tabs: { id: HubTab; label: string }[] = [
    { id: 'activity', label: 'Activity & photos' },
    { id: 'courses', label: 'Courses & schedule' },
    { id: 'waivers', label: 'Forms & waivers' },
  ]

  return (
    <ParentShell
      activePath={PARENT_SWIMMERS_PATH}
      onNavigate={onNavigate}
      screenTitle="Student details"
      onBack={() => goBack(backTarget)}
    >
      <div className="flex flex-col pb-8 pt-5">
        <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 basis-36 items-start gap-3.5">
              <ProfileAvatar firstName={swimmer?.firstName} lastName={swimmer?.lastName} avatarUrl={swimmer?.avatarUrl} size="xl" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="break-words text-2xl font-bold tracking-tight text-slate-900">{loading ? <SkeletonLine label="Loading student…" /> : fullName}</h2>
                  {!loading && swimmer && <Badge tone={enrolled ? 'success' : 'warning'} size="sm">
                    {enrolled ? 'Enrolled' : pendingEnrollment ? 'Pending' : 'Not enrolled'}
                  </Badge>}
                </div>
                <p className="mt-0.5 text-body-sm text-on-surface-variant">
                  {age != null ? `Age ${age}` : 'Age not set'}
                  {swimmer?.dateOfBirth ? ` · Born ${formatDateOfBirth(swimmer.dateOfBirth)}` : ''}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-2">
              <button type="button" aria-label={`Edit ${fullName}’s profile`} title="Edit profile" disabled={loading || !swimmer} onClick={() => onNavigate(parentEditSwimmerPath(childId))} className="grid size-11 place-items-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50"><MaterialIcon name="edit" size={20} /></button>
              {!loading && swimmer && !enrolled && !pendingEnrollment ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => onNavigate(parentEnrollPath({ childId, from: parentSwimmerPath(childId) }))}
                >
                  Find a course
                </Button>
              ) : null}
            </div>
          </div>
          {swimmer ? (
            <HealthNotesCard
              variant="embedded"
              className="mt-5"
              notes={swimmer.notes}
              emptyText="No health notes yet. Use Edit profile to add allergies, medications, or anything the instructor should know."
            />
          ) : null}
        </section>

        {parentId && !loading ? <div className="mt-3"><OpenBookingCards parentId={parentId} childId={childId} version={swimmer} onNavigate={onNavigate} /></div> : null}

        <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1" role="tablist">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={cn(
                'min-h-11 rounded-lg px-2 py-2 text-xs font-semibold sm:text-sm',
                tab === item.id
                  ? 'bg-white text-sky-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900',
              )}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {error ? (
          <p role="alert" className="mt-3 rounded-2xl bg-error-container px-3 py-2 text-body-sm text-on-error-container">
            {parentErrorMessage(error)}{' '}
            <button type="button" className="min-h-11 font-semibold underline" onClick={() => void load()}>Try again</button>
          </p>
        ) : null}

        {loading ? <SkeletonCards layout="studentSummary" count={1} label="Loading student…" /> : null}

        {!loading && tab === 'activity' ? (
          <section className="mt-3 pb-8" aria-label="Activity and photos">
            <ProgressTimeline
              logs={logs}
              emptyTitle="No updates yet"
              emptyDescription="Your instructor will post notes and photos from sessions."
              contextFor={(log) => courses.find((row) => row.courseId === log.courseId)?.courseName?.trim() || null}
              footerFor={(log) => {
                const cheer = cheers.get(log.id) ?? { count: 0, cheeredByMe: false }
                return (
                  <>
                    <p className="text-sm text-slate-600">
                      {cheer.count === 0
                        ? 'Be the first to cheer'
                        : `${cheer.count} ${cheer.count === 1 ? 'cheer' : 'cheers'}`}
                    </p>
                    <button
                      type="button"
                      aria-pressed={cheer.cheeredByMe}
                      disabled={!parentId || cheerBusyId === log.id}
                      onClick={() => void toggleCheer(log.id)}
                      className={cn(
                        'inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold disabled:opacity-60',
                        cheer.cheeredByMe
                          ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                          : 'border border-slate-200 bg-white text-sky-700 hover:bg-slate-50',
                      )}
                    >
                      <MaterialIcon
                        name="favorite"
                        size={16}
                        filled={cheer.cheeredByMe}
                        className={cheer.cheeredByMe ? 'text-rose-500' : undefined}
                      />
                      {cheer.cheeredByMe ? 'Cheered' : 'Cheer'}
                    </button>
                  </>
                )
              }}
            />
          </section>
        ) : null}

        {!loading && tab === 'courses' ? (
          <section className="mt-3 flex flex-col gap-3 pb-8" aria-label="Courses and schedule">
            <ScheduleChangeNotices childId={childId} onNavigate={onNavigate} />
            {courses.length === 0 ? (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-outline-variant/50 px-4 py-8 text-center">
                <p className="text-body-sm text-on-surface-variant">Not enrolled in a course yet.</p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => onNavigate(parentEnrollPath({ childId, from: parentSwimmerPath(childId) }))}
                >
                  Find a course
                </Button>
              </div>
            ) : (
              <ul className="stagger grid grid-cols-1 gap-3 lg:grid-cols-2">
                {courses.map((enrollment, index) => {
                  const courseId = enrollment.courseId
                  const sessionTime = parentEnrollmentTimeLabel(enrollment)
                  const openCourse = () => {
                    if (!courseId) return
                    onNavigate(parentSwimmerCoursePath(childId, courseId, {
                      from: parentSwimmerPath(childId, { tab: 'courses' }),
                    }))
                  }
                  const season = formatSeasonRangeLabel(enrollment.seasonStart, enrollment.seasonEnd)
                  return (
                    <li key={courseId}>
                      <CourseOverviewCard
                        accent={accentForCourse(courseId, index)}
                        title={enrollment.courseName ?? 'Course'}
                        courseType={enrollment.courseTypeName}
                        status={enrollment.status === 'pending' ? 'pending' : 'active'}
                        activeLabel="Enrolled"
                        instructor={enrollment.instructorName?.trim() || 'not set'}
                        schedule={sessionTime}
                        scheduleLabel="Session time"
                        scheduleNote={sessionTime === 'Time not assigned yet' ? 'Your instructor will assign a session time.' : undefined}
                        location={enrollment.location?.trim() || 'Location not set'}
                        season={season}
                        onOpen={openCourse}
                      />
                    </li>
                  )
                })}
              </ul>
            )}
            <Button
              type="button"
              fullWidth
              className="h-11"
              onClick={() => onNavigate(parentEnrollPath({ childId, from: parentSwimmerPath(childId) }))}
            >
              <MaterialIcon name="add" size={18} />
              Add another course
            </Button>
          </section>
        ) : null}

        {!loading && tab === 'waivers' ? (
          <section className="mt-3 flex flex-col gap-4 pb-8" aria-label="Forms and waivers">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Forms &amp; waivers</h2>
              <p className="mt-1 text-sm text-slate-600">Sign pending course forms or open Document history for previous records.</p>
            </div>
            <section className="rounded-2xl border border-slate-100 bg-white p-4 sm:p-5 shadow-sm" aria-labelledby="pending-forms-title">
              <div className="flex items-center justify-between gap-2">
                <h3 id="pending-forms-title" className="flex items-center gap-1.5 font-bold text-slate-900">
                  <MaterialIcon name="draw" size={20} className="text-sky-800" /> Forms to sign
                </h3>
                {pendingCount > 0 ? <StatusBadge tone="attention">{pendingCount} pending</StatusBadge> : null}
              </div>
              {pendingFormGroups.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">
                  {hasCourseForms ? 'All assigned course forms are signed.' : 'No course forms assigned yet. Your instructor will add them here when needed.'}
                </p>
              ) : (
                <div className="mt-4 flex flex-col gap-4">
                  {pendingFormGroups.map(({ course, forms: pendingForms }) => (
                    <div key={course.courseId}>
                      <h4 className="mb-2 text-sm font-semibold text-slate-700">{course.courseName ?? 'Course'}</h4>
                      <ul className="flex flex-col gap-2">
                        {pendingForms.map((form) => (
                          <li key={form.templateId}>
                            <button
                              type="button"
                              aria-label={`Sign ${form.title} for ${course.courseName ?? 'course'}`}
                              onClick={() => onNavigate(parentQuestionnairePath(childId, course.courseId!, form.templateId))}
                              className="interactive-card flex min-h-11 w-full items-center gap-3 rounded-lg bg-slate-100 px-3 py-3 text-left hover:bg-slate-200"
                            >
                              <MaterialIcon name="description" size={20} className="shrink-0 text-amber-700" />
                              <span className="min-w-0 flex-1">
                                <span className="block break-words text-sm font-semibold text-slate-900">{form.title}</span>
                                <span className="mt-0.5 block text-xs text-slate-600">{form.isMandatoryForEnrollment ? 'Required to enroll' : 'Course form'}</span>
                              </span>
                              <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-amber-900">Sign <MaterialIcon name="chevron_right" size={18} /></span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </section>
            <button
              type="button"
              onClick={() => onNavigate(parentDocumentHistoryPath(childId))}
              className="interactive-card flex w-full items-center gap-3 rounded-2xl border border-slate-100 bg-white p-4 sm:p-5 text-left shadow-sm hover:bg-slate-50"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-800"><MaterialIcon name="history" size={22} /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-slate-900">Document history</span>
                <span className="mt-1 block text-sm text-slate-600">View and download previous signed forms and daily check-ins.</span>
              </span>
              <MaterialIcon name="chevron_right" size={22} className="shrink-0 text-sky-800" />
            </button>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-sm text-slate-600">Need to complete today’s check-in? Open Today before the session.</p>
              <button type="button" onClick={() => onNavigate(PARENT_HOME_PATH)} className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-sky-800 hover:underline">
                Go to Today <MaterialIcon name="arrow_forward" size={18} />
              </button>
            </div>
          </section>
        ) : null}
      </div>
      <Toast message={toast} />
    </ParentShell>
  )
}
