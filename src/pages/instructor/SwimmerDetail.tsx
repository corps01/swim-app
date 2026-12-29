import { WorkspaceTabs } from '../../components/ui/WorkspaceTabs'
import { PrivateNoteCard } from '../../components/instructor/PrivateNoteCard'
import { scheduleRequest } from '../../lib/scheduleRequest'
import { SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchInstructorStudent, type InstructorStudentRecord } from '../../lib/api/instructorStudent'
import { ageFromDateOfBirth, formatDateOfBirth } from '../../lib/swimmers'
import { formatAppError } from '../../lib/errors'
import {
  INSTRUCTOR_SWIMMERS_PATH,
  instructorBackTarget,
  instructorCourseDetailPath,
  instructorEditCoursePath,
  instructorProgressLogPath,
  instructorSubmissionPath,
  instructorSwimmerPath,
  type InstructorStudentTab,
} from '../../lib/appNavigation'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { HealthNotesCard } from '../../components/common/HealthNotesCard'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { AlertMessage, MaterialIcon, ProfileAvatar, SectionCard } from '../../components/ui'
import { ActionButton } from '../../components/ui/ActionButton'
import { RecordContextMenu } from '../../components/ui/RecordContextMenu'
import { accentForCourse } from '../../lib/courseAccent'
import { CompactCourseHeader } from '../../components/home/CompactCourseHeader'
import { ActivityTab } from './swimmer/ActivityTab'
import { BudsHealthTab } from './swimmer/BudsHealthTab'
import { WaiversTab } from './swimmer/WaiversTab'

interface InstructorSwimmerDetailProps {
  childId: string
  tab: InstructorStudentTab
  onNavigate: (path: string) => void
}

const TABS: { id: InstructorStudentTab; label: string; icon: string }[] = [
  { id: 'activity', label: 'Activity', icon: 'photo_library' },
  { id: 'buds', label: 'Check-ins & health', icon: 'health_and_safety' },
  { id: 'waivers', label: 'Waivers', icon: 'description' },
]

export function InstructorSwimmerDetail({ childId, tab, onNavigate }: InstructorSwimmerDetailProps) {
  const { search, replace, goBack } = useAppPath()
  const { user } = useAuth()
  const backTarget = useMemo(() => instructorBackTarget(search, INSTRUCTOR_SWIMMERS_PATH), [search])

  const [record, setRecord] = useState<InstructorStudentRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setRecord(await fetchInstructorStudent(childId))
    } catch (err) {
      setError(formatAppError(err))
      setRecord(null)
    } finally {
      setLoading(false)
    }
  }, [childId])

  useEffect(() => scheduleRequest(load), [load])

  function selectTab(next: InstructorStudentTab) {
    if (next === tab) return
    const from = new URLSearchParams(search).get('from')?.trim()
    replace(instructorSwimmerPath(childId, { tab: next, from: from || undefined }))
  }

  function openSubmission(submissionId: string) {
    onNavigate(instructorSubmissionPath(submissionId, { from: 'student', childId }))
  }

  const profile = record?.profile ?? null
  const fullName = profile ? `${profile.firstName} ${profile.lastName}`.trim() : 'Student'
  const age = profile?.dateOfBirth ? ageFromDateOfBirth(profile.dateOfBirth) : null
  const [smsConsent, setSmsConsent] = useState<string | null>(null)
  const phone = profile?.parentPhone?.replace(/\s/g, '') || null
  const firstCourseId = profile?.courses[0]?.courseId ?? null

  return (
    <InstructorShell
      activeTab="swimmers"
      onNavigate={onNavigate}
      instructorName={user?.fullName ?? 'Instructor'}
      wideContent
      screenTitle="Student details"
      onBack={() => goBack(backTarget)}
    >
      <div className="flex flex-col px-margin-screen pt-5">
        {error ? <AlertMessage className="mb-4">{error}</AlertMessage> : null}
        {loading && !record ? <SkeletonCards layout="studentSummary" count={1} label="Loading student…" /> : null}
        {!loading && !profile && !error ? (
          <p className="rounded-2xl border border-slate-100 bg-white p-4 sm:p-6 text-sm text-slate-600 shadow-sm">
            This student is not on your roster.
          </p>
        ) : null}

        {profile ? (
          <div className="flex flex-col gap-4 pb-10">
            <section
              aria-label="Student profile"
              className="flex flex-col gap-5 rounded-2xl border border-slate-100 bg-white p-4 sm:p-6 shadow-sm md:flex-row md:items-center md:justify-between"
            >
              <div className="flex min-w-0 items-center gap-4">
                <ProfileAvatar firstName={profile.firstName} lastName={profile.lastName} avatarUrl={profile.avatarUrl} size="xl" />
                <div className="min-w-0">
                  <h1 className="truncate text-2xl font-bold tracking-tight text-slate-900">{fullName}</h1>
                  <p className="mt-0.5 text-sm text-slate-600">
                    {age != null ? `${age} years old` : 'Age unknown'}
                    {profile.dateOfBirth ? ` · Born ${formatDateOfBirth(profile.dateOfBirth)}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-3 rounded-xl bg-slate-50 p-4 md:min-w-72">
                <div>
                  <p className="text-xs font-semibold text-slate-500">Parent contact</p>
                  <p className="mt-1 flex items-center gap-1.5 font-semibold text-slate-900">
                    <MaterialIcon name="family_restroom" size={18} className="text-sky-700" />
                    {profile.parentName}
                  </p>
                  <p className="mt-0.5 text-sm text-slate-600">{profile.parentPhone ?? 'No phone on file'}</p>
                </div>
                {phone ? (
                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={`tel:${phone}`}
                      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-primary text-sm font-semibold text-white hover:bg-primary-hover"
                    >
                      <MaterialIcon name="call" size={18} />
                      Call
                    </a>
                    {smsConsent === phone ? (
                      <a href={`sms:${phone}`} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border font-semibold text-primary">
                        <MaterialIcon name="chat" size={18} /> Text parent
                      </a>
                    ) : null}
                    <label className="col-span-2 flex min-h-11 items-center gap-2 text-sm text-on-surface">
                      <input type="checkbox" checked={smsConsent === phone} onChange={event => setSmsConsent(event.target.checked ? phone : null)} />
                      I have this parent’s permission to text this number about Sessions.
                    </label>
                  </div>
                ) : null}
              </div>
            </section>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <SectionCard title="Active courses" icon="menu_book" count={profile.courses.length}>
                {profile.courses.length === 0 ? (
                  <p className="text-sm text-slate-500">No active course on your roster.</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {profile.courses.map((swimCourse, index) => {
                      const openCourse = () => onNavigate(instructorCourseDetailPath(swimCourse.courseId, { from: 'swimmers' }))
                      const editCourse = () => onNavigate(instructorEditCoursePath(swimCourse.courseId, { from: 'swimmers' }))
                      return (
                        <li key={swimCourse.courseId}>
                          <RecordContextMenu label={swimCourse.name} actions={[
                            { label: 'Open course', icon: 'open_in_new', onSelect: openCourse },
                            { label: 'Edit course', icon: 'edit', onSelect: editCourse },
                          ]}>
                            {menuHandlers => (
                              <div className="interactive-card overflow-hidden rounded-xl border border-outline-variant/25 bg-surface-container-lowest shadow-sm" {...menuHandlers}>
                                <button type="button" onClick={openCourse} className="block w-full text-left"
                                  aria-label={`Open ${swimCourse.name}`} data-record-context-trigger>
                                  <CompactCourseHeader accent={accentForCourse(swimCourse.courseId, index)} title={swimCourse.name} />
                                  <span className="flex items-center justify-between gap-3 px-4 pb-3 pt-2">
                                    <span className="min-w-0 break-words text-sm text-slate-600">
                                      {swimCourse.schedule?.trim() || 'Schedule not set'}
                                      {swimCourse.location?.trim() ? ` · ${swimCourse.location}` : ''}
                                    </span>
                                    <MaterialIcon name="chevron_right" size={20} className="shrink-0 text-slate-400" />
                                  </span>
                                </button>
                                <div className="flex justify-end border-t border-outline-variant/25 px-2 py-1">
                                  <ActionButton variant="ghost" size="sm" aria-label={`Edit course: ${swimCourse.name}`}
                                    onClick={editCourse} leadingIcon={<MaterialIcon name="edit" size={18} />}>
                                    Edit course
                                  </ActionButton>
                                </div>
                              </div>
                            )}
                          </RecordContextMenu>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </SectionCard>

              <HealthNotesCard notes={profile.notes} emptyText="The parent hasn't added any health notes." />
            </div>

            {user?.id ? <PrivateNoteCard key={childId} instructorId={user.id} childId={childId} /> : null}

            <WorkspaceTabs id="swimmer-tab" label="Student workspace" items={TABS} active={tab}
              onSelect={selectTab} className="mt-2 grid-cols-3" />

            <section id="swimmer-tab-panel" role="tabpanel" aria-labelledby={`swimmer-tab-${tab}`}>
              {tab === 'activity' ? (
                <div className="mb-4 flex justify-end">
                  <button
                    type="button"
                    disabled={!profile}
                    onClick={() => onNavigate(instructorProgressLogPath({ childId, courseId: firstCourseId, from: 'student' }))}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-white shadow-sm hover:bg-primary-hover disabled:opacity-50"
                  >
                    <MaterialIcon name="photo_camera" size={18} />
                    Log progress
                  </button>
                </div>
              ) : null}
              {tab === 'activity' ? (
                <ActivityTab
                  logs={record?.logs ?? []}
                  cheerCounts={record?.cheerCounts ?? new Map()}
                  currentUserId={user?.id ?? null}
                  onChanged={load}
                />
              ) : null}
              {tab === 'buds' ? (
                <BudsHealthTab
                  childId={childId}
                  todayFitness={record?.todayFitness ?? null}
                  healthDays={record?.healthDays ?? []}
                  onOpenSubmission={openSubmission}
                />
              ) : null}
              {tab === 'waivers' ? (
                <WaiversTab waivers={record?.waivers ?? []} onOpenSubmission={openSubmission} />
              ) : null}
            </section>
          </div>
        ) : null}
      </div>
    </InstructorShell>
  )
}
