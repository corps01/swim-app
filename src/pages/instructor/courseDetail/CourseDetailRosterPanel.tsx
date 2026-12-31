import { useStudentWords } from '../../../contexts/useStudentWords'
import { BookingControls } from '../../../components/payments/BookingControls'
import { BookingLedger } from '../../../components/payments/BookingLedger'
import { useEffect, useMemo, useState } from 'react'
import {
  AlertMessage,
  EmptyState,
  MaterialIcon,
  ProfileAvatar,
  StatusBadge,
} from '../../../components/ui'
import { fetchCourseGuests, removeChildFromCourse } from '../../../lib/api/courseRoster'
import { enrollLinkedStudent } from '../../../lib/api/schedule'
import type { InstructorSwimmerEntry } from '../../../lib/api/instructorSwimmers'
import type { SessionDeckSwimmer } from '../../../lib/api/sessionDeck'
import { instructorCourseDetailPath, instructorCoursePolicyPath, instructorCourseWaitlistPath, instructorSwimmerPath } from '../../../lib/appNavigation'
import { formatSlotAssignmentsCondensed } from '../../../lib/courseSchedule'
import { cn } from '../../../lib/cn'
import { formatAppError } from '../../../lib/errors'
import { formatCourseCodeDisplay } from '../../../lib/instructorInvite'
import { ageFromDateOfBirth } from '../../../lib/swimmers'
import { LoadingSkeleton, SkeletonRows } from '../../../components/ui/LoadingSkeleton'
import { useInstructorSwimmers } from '../../../hooks/useInstructorSwimmers'
import { ActionButton } from '../../../components/ui/ActionButton'

interface CourseDetailRosterPanelProps {
  courseId: string
  courseCode: string
  cancelled: boolean
  maxCapacity: number | null
  slotIntervalMinutes: number | null
  selfPath: string
  onNavigate: (path: string) => void
  onToast: (message: string) => void
  roster: SessionDeckSwimmer[]
  rosterLoading: boolean
  rosterError: string | null
  onRosterChanged: () => Promise<void>
}

export function CourseDetailRosterPanel({
  courseId,
  courseCode,
  cancelled,
  maxCapacity,
  slotIntervalMinutes,
  selfPath,
  onNavigate,
  onToast,
  roster,
  rosterLoading,
  rosterError,
  onRosterChanged,
}: CourseDetailRosterPanelProps) {
  const words = useStudentWords()
  const [error, setError] = useState<string | null>(null)
  const [rosterQuery, setRosterQuery] = useState('')
  const [candidateQuery, setCandidateQuery] = useState('')
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null)
  const [justAdded, setJustAdded] = useState<{ childId: string; name: string } | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [assigning, setAssigning] = useState(false)
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [guests, setGuests] = useState<Set<string>>(new Set())
  useEffect(() => {
    let current = true
    // Without this the roster still works; guests are only labelled less exactly.
    fetchCourseGuests(courseId).then(ids => { if (current) setGuests(ids) }, () => {})
    return () => { current = false }
  }, [courseId, roster])

  const { swimmers: candidates, loading: candidatesLoading, error: candidatesError, refresh: refreshCandidates } = useInstructorSwimmers(undefined, addOpen)

  const enrolledIds = useMemo(() => new Set(roster.map((swimmer) => swimmer.childId).filter(id => !guests.has(id))), [roster, guests])
  const available = useMemo(() => {
    const byChild = new Map<string, InstructorSwimmerEntry>()
    for (const entry of candidates) {
      if (!enrolledIds.has(entry.childId) && !byChild.has(entry.childId)) byChild.set(entry.childId, entry)
    }
    const needle = candidateQuery.trim().toLowerCase()
    return [...byChild.values()]
      .filter((entry) =>
        needle ? `${entry.firstName} ${entry.lastName} ${entry.parentName}`.toLowerCase().includes(needle) : true,
      )
      .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`))
  }, [candidates, enrolledIds, candidateQuery])

  const filteredRoster = useMemo(() => {
    const needle = rosterQuery.trim().toLowerCase()
    if (!needle) return roster
    return roster.filter((swimmer) => `${swimmer.firstName} ${swimmer.lastName} ${swimmer.parentName} ${swimmer.parentPhone ?? ''}`.toLowerCase().includes(needle))
  }, [roster, rosterQuery])

  function chooseTime(childId: string) {
    onNavigate(instructorCourseDetailPath(courseId, { tab: 'schedule', from: 'courses', childId }))
  }

  async function enroll(childId: string, name: string) {
    if (assigning) return
    setAssigning(true)
    setError(null)
    try {
      await enrollLinkedStudent(courseId, childId)
      await onRosterChanged()
      if (addOpen) void refreshCandidates()
      setSelectedChildId(null)
      setCandidateQuery('')
      setJustAdded({ childId, name })
      onToast(`${name} enrolled in the course.`)
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setAssigning(false)
    }
  }

  async function removeSwimmer(swimmer: SessionDeckSwimmer) {
    setRemovingId(swimmer.childId)
    setError(null)
    try {
      await removeChildFromCourse({ courseId, childId: swimmer.childId })
      setConfirmRemoveId(null)
      setJustAdded(current => current?.childId === swimmer.childId ? null : current)
      onToast(`${swimmer.firstName} removed from the course.`)
      await onRosterChanged()
      if (addOpen) void refreshCandidates()
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setRemovingId(null)
    }
  }

  const enrolledCount = enrolledIds.size
  const capacity = maxCapacity
  const overCapacity = capacity != null && enrolledCount >= capacity

  return (
    <div className="flex flex-col gap-3">
      {error ? <AlertMessage>{error}</AlertMessage> : null}
      {rosterError ? <div className="space-y-2"><AlertMessage>{rosterError}</AlertMessage><ActionButton variant="secondary" onClick={() => void onRosterChanged()}>Retry roster</ActionButton></div> : null}
      {justAdded && slotIntervalMinutes ? <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-100 p-3 text-sm text-on-surface"><span>{justAdded.name} is enrolled but has no weekly time yet.</span><ActionButton onClick={() => chooseTime(justAdded.childId)}>Choose a weekly time</ActionButton></div> : null}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        {rosterLoading ? <LoadingSkeleton label="Loading enrollment count" className="block shrink-0" inline><span className="block h-11 w-28 rounded-lg bg-aqua-mist" /></LoadingSkeleton>
          : rosterError && roster.length === 0 ? null : <span className={cn('inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-full px-3 text-sm font-semibold', overCapacity ? 'bg-amber-100 text-amber-900' : 'bg-secondary-fixed text-on-secondary-fixed-variant')}>
          <span aria-hidden="true" className="size-2 rounded-full bg-current" />
          {capacity != null ? `${enrolledCount} / ${capacity} enrolled` : `${enrolledCount} enrolled`}
        </span>}
        <label className="relative min-w-0 flex-1 sm:ml-2">
          <span className="sr-only">Search enrolled {words.many} and parents</span>
          <MaterialIcon name="search" size={19} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
          <input type="search" value={rosterQuery} onChange={event => setRosterQuery(event.target.value)} placeholder={`Search by ${words.one} or parent name…`} className="h-11 w-full rounded-lg border border-outline-variant/50 bg-surface-container-lowest pl-10 pr-3 text-body-md text-on-surface outline-none placeholder:text-on-surface-variant focus:border-primary" />
        </label>
        <ActionButton className="w-full shrink-0 sm:w-auto" aria-expanded={addOpen} aria-controls="add-student-panel" disabled={rosterLoading || Boolean(rosterError)} onClick={() => setAddOpen(open => !open)}>
          <MaterialIcon name={addOpen ? 'close' : 'add'} size={18} />
          {addOpen ? 'Done' : `Add ${words.one}`}
        </ActionButton>
      </div>

      {rosterLoading ? <SkeletonRows label="Loading course roster" />
        : roster.length === 0 ? (
        rosterError ? null : <EmptyState title={`No ${words.many} yet`} description={cancelled ? 'This course is cancelled.' : `Use Add ${words.one} or share code ${formatCourseCodeDisplay(courseCode)} so parents can join.`} />
      ) : filteredRoster.length === 0 ? (
        <EmptyState title={`No ${words.many} found`} icon="search_off" description={`Try another ${words.one} or parent name.`} action={<ActionButton onClick={() => setRosterQuery('')}>Clear search</ActionButton>} />
      ) : (
        <ul className="divide-y divide-outline-variant/40" aria-label={`Enrolled ${words.many}`}>
          {filteredRoster.map(swimmer => {
            const fullName = `${swimmer.firstName} ${swimmer.lastName}`.trim()
            const age = swimmer.dateOfBirth ? ageFromDateOfBirth(swimmer.dateOfBirth) : null
            const parentDetails = [swimmer.parentName, swimmer.parentPhone, age != null ? `Age ${age}` : null].filter(Boolean).join(' · ')
            const slot = formatSlotAssignmentsCondensed(swimmer.slotAssignments, swimmer.slotIntervalMinutes)
            const confirming = confirmRemoveId === swimmer.childId
            return <li key={swimmer.childId} className={cn('flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3', confirming && '-mx-3 rounded-xl bg-error-container/40 px-3')}>
              <button type="button" onClick={() => onNavigate(instructorSwimmerPath(swimmer.childId, { from: selfPath }))} className="flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                <ProfileAvatar firstName={swimmer.firstName} lastName={swimmer.lastName} size="sm" />
                <span className="min-w-0"><span className="block truncate text-base font-semibold text-on-surface">{fullName}</span><span className="block truncate text-sm text-on-surface-variant" title={parentDetails}>{parentDetails || 'Parent details unavailable'}</span></span>
              </button>
              {confirming ? <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3"><span className="text-sm font-semibold text-on-error-container">Remove {fullName} from this course?</span><div className="flex items-center gap-2"><ActionButton variant="secondary" onClick={() => setConfirmRemoveId(null)}>Cancel</ActionButton><ActionButton className="bg-error text-on-error hover:bg-error/90" disabled={removingId === swimmer.childId} onClick={() => void removeSwimmer(swimmer)}>{removingId === swimmer.childId ? 'Removing…' : 'Confirm remove'}</ActionButton></div></div> : <div className="flex flex-wrap items-center gap-2 sm:shrink-0 ">
                {swimmer.enrollmentStatus === 'pending' ? <StatusBadge tone="attention">Pending</StatusBadge> : null}
                {guests.has(swimmer.childId) ? <><StatusBadge tone="neutral">Single Sessions</StatusBadge><ActionButton variant="secondary" size="sm" disabled={assigning} aria-label={`Enroll ${fullName} in this course`} onClick={() => void enroll(swimmer.childId, swimmer.firstName)}>Enroll</ActionButton></> : slot ? <span className="text-sm text-on-surface-variant">{slot}</span> : (
                  <StatusBadge tone={slotIntervalMinutes ? 'attention' : 'neutral'}>{slotIntervalMinutes ? 'Unassigned' : 'Whole Session'}</StatusBadge>
                )}
                {slotIntervalMinutes && !guests.has(swimmer.childId) ? <ActionButton variant="secondary" size="sm" onClick={() => chooseTime(swimmer.childId)}
                  aria-label={`${slot ? 'Change' : 'Choose'} weekly time for ${fullName}`}>{slot ? 'Change weekly time' : 'Choose weekly time'}</ActionButton> : null}
                <ActionButton variant="ghost" size="sm" className="text-error" onClick={() => setConfirmRemoveId(swimmer.childId)}
                  disabled={Boolean(rosterError)} aria-label={`Remove ${fullName} from course`}>Remove</ActionButton>
              </div>}
            </li>
          })}
        </ul>
      )}

      {addOpen ? <section id="add-student-panel" aria-label={`Add ${words.one}`} className="rounded-2xl bg-surface-container-low p-card-padding">
        <div className="mb-3"><h3 className="font-semibold text-on-surface">Add {words.one}</h3><p className="mt-1 text-sm text-on-surface-variant">Choose from {words.many} already in another course. New families can join from Share.</p></div>
        <label className="relative block"><span className="sr-only">Search {words.many} to add</span><MaterialIcon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" /><input type="search" value={candidateQuery} onChange={event => setCandidateQuery(event.target.value)} placeholder={`Search ${words.many} to add`} className="h-11 w-full rounded-lg border border-outline-variant/50 bg-surface-container-lowest pl-9 pr-3 text-body-md text-on-surface outline-none focus:border-primary" /></label>
        {candidatesLoading ? <SkeletonRows label={`Loading ${words.many} to add`} count={2} className="mt-2" />
          : candidatesError ? <div className="mt-2 space-y-2"><AlertMessage>{candidatesError}</AlertMessage><ActionButton variant="secondary" onClick={() => void refreshCandidates()}>Retry {words.many}</ActionButton></div>
          : available.length === 0 ? <p className="mt-2 text-sm text-on-surface-variant">{candidateQuery.trim() ? `No ${words.many} match that search.` : !roster.length && !candidates.length ? `You have no ${words.many} yet. Share the course code so families can join.` : `Every ${words.one} on your roster is already in this course.`}</p> : <ul role="listbox" aria-label={`${words.Many} to add`} className="mt-2 max-h-64 overflow-y-auto divide-y divide-outline-variant/40">
          {available.map(entry => {
            const selected = selectedChildId === entry.childId
            return <li key={entry.childId} role="option" aria-selected={selected}><button type="button" onClick={() => setSelectedChildId(selected ? null : entry.childId)} className={cn('flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left', selected ? 'bg-primary-fixed/40' : 'hover:bg-surface-container-low')}><ProfileAvatar firstName={entry.firstName} lastName={entry.lastName} size="sm" /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-on-surface">{entry.firstName} {entry.lastName}</span><span className="block truncate text-xs text-on-surface-variant">{entry.courseLabel} · Parent: {entry.parentName}</span></span>{selected ? <MaterialIcon name="check_circle" size={20} className="text-primary" filled /> : null}</button></li>
          })}
        </ul>}
        <ActionButton className="mt-2 w-full sm:w-auto" disabled={!selectedChildId || assigning || candidatesLoading || Boolean(candidatesError) || Boolean(rosterError)} onClick={() => { const student = available.find(entry => entry.childId === selectedChildId); if (student) void enroll(student.childId, student.firstName) }}><MaterialIcon name="person_add" size={18} />{assigning ? 'Enrolling…' : `Enroll ${words.one}`}</ActionButton>
      </section> : null}

      <section aria-label="Course bookings" className="mt-3 grid gap-3 border-t border-border pt-4">
        <h3 className="text-title-lg text-on-surface">Bookings</h3>
      <div className="flex flex-wrap gap-2">
        <ActionButton variant="secondary" onClick={() => onNavigate(instructorCourseWaitlistPath(courseId))}>Booking rules &amp; waitlist</ActionButton>
        <ActionButton variant="secondary" onClick={() => onNavigate(instructorCoursePolicyPath(courseId))}>Cancellation policy</ActionButton>
      </div>
      <BookingControls key={courseId} course={courseId}/><BookingLedger course={courseId}/>
      </section>
    </div>
  )
}
