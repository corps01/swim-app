import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertMessage,
  EmptyState,
  MaterialIcon,
  ProfileAvatar,
  SectionCard,
  StatusBadge,
} from '../../../components/ui'
import { assignChildToCourse, removeChildFromCourse } from '../../../lib/api/courseRoster'
import { fetchInstructorSwimmers, type InstructorSwimmerEntry } from '../../../lib/api/instructorSwimmers'
import { fetchSessionDeckSwimmers, type SessionDeckSwimmer } from '../../../lib/api/sessionDeck'
import { instructorSwimmerPath } from '../../../lib/appNavigation'
import { formatSlotAssignments } from '../../../lib/courseSchedule'
import { cn } from '../../../lib/cn'
import { formatAppError } from '../../../lib/errors'
import { formatCourseCodeDisplay } from '../../../lib/instructorInvite'
import { ageFromDateOfBirth } from '../../../lib/swimmers'

interface CourseDetailRosterPanelProps {
  courseId: string
  courseCode: string
  maxCapacity: number | null
  selfPath: string
  onNavigate: (path: string) => void
  onToast: (message: string) => void
  onRosterChanged: () => void
}

export function CourseDetailRosterPanel({
  courseId,
  courseCode,
  maxCapacity,
  selfPath,
  onNavigate,
  onToast,
  onRosterChanged,
}: CourseDetailRosterPanelProps) {
  const [roster, setRoster] = useState<SessionDeckSwimmer[]>([])
  const [candidates, setCandidates] = useState<InstructorSwimmerEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null)
  const [assigning, setAssigning] = useState(false)
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)

  const loadRoster = useCallback(async () => {
    const [nextRoster, allSwimmers] = await Promise.all([
      fetchSessionDeckSwimmers(courseId),
      fetchInstructorSwimmers(),
    ])
    setRoster(nextRoster)
    setCandidates(allSwimmers)
  }, [courseId])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    void loadRoster()
      .catch((err: unknown) => {
        if (!cancelled) setError(formatAppError(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [loadRoster])

  const enrolledIds = useMemo(() => new Set(roster.map((swimmer) => swimmer.childId)), [roster])
  const available = useMemo(() => {
    const byChild = new Map<string, InstructorSwimmerEntry>()
    for (const entry of candidates) {
      if (!enrolledIds.has(entry.childId) && !byChild.has(entry.childId)) byChild.set(entry.childId, entry)
    }
    const needle = query.trim().toLowerCase()
    return [...byChild.values()]
      .filter((entry) =>
        needle ? `${entry.firstName} ${entry.lastName} ${entry.parentName}`.toLowerCase().includes(needle) : true,
      )
      .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`))
  }, [candidates, enrolledIds, query])

  async function assignSelected() {
    if (!selectedChildId) return
    const swimmer = available.find((entry) => entry.childId === selectedChildId)
    setAssigning(true)
    setError(null)
    try {
      await assignChildToCourse({ courseId, childId: selectedChildId })
      await loadRoster()
      onRosterChanged()
      setSelectedChildId(null)
      setQuery('')
      onToast(`${swimmer ? swimmer.firstName : 'Swimmer'} added to the course.`)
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
      onToast(`${swimmer.firstName} removed from the course.`)
      await loadRoster()
      onRosterChanged()
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setRemovingId(null)
    }
  }

  const enrolledCount = roster.length
  const capacity = maxCapacity
  const overCapacity = capacity != null && enrolledCount >= capacity

  if (loading) {
    return <p className="py-8 text-center text-sm text-slate-500">Loading roster…</p>
  }

  return (
    <div className="flex flex-col gap-4">
      {error ? <AlertMessage>{error}</AlertMessage> : null}
      <SectionCard
        title="Add a swimmer"
        icon="person_add"
        description="Swimmers already in your other courses. New families join with the Share tab."
      >
        <label className="flex flex-col gap-1">
          <span className="sr-only">Search swimmers</span>
          <span className="relative">
            <MaterialIcon
              name="search"
              size={18}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by swimmer or parent name"
              className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-cyan-700 focus:ring-2 focus:ring-cyan-700/20"
            />
          </span>
        </label>

        {available.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            {query.trim() ? 'No swimmers match that search.' : 'Every swimmer on your roster is already in this course.'}
          </p>
        ) : (
          <ul
            role="listbox"
            aria-label="Swimmers to add"
            className="mt-3 flex max-h-64 flex-col gap-1 overflow-y-auto rounded-xl border border-slate-100 p-1"
          >
            {available.map((entry) => {
              const selected = selectedChildId === entry.childId
              return (
                <li key={entry.childId} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    onClick={() => setSelectedChildId(selected ? null : entry.childId)}
                    className={cn(
                      'interactive-card flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left',
                      selected ? 'bg-emerald-50 ring-2 ring-cyan-700' : 'hover:bg-slate-50',
                    )}
                  >
                    <ProfileAvatar firstName={entry.firstName} lastName={entry.lastName} size="xs" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-900">
                        {entry.firstName} {entry.lastName}
                      </span>
                      <span className="block truncate text-xs text-slate-500">
                        {entry.courseLabel} · Parent: {entry.parentName}
                      </span>
                    </span>
                    {selected ? <MaterialIcon name="check_circle" size={18} className="text-cyan-700" filled /> : null}
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        <button
          type="button"
          disabled={!selectedChildId || assigning}
          onClick={() => void assignSelected()}
          className="mt-3 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-cyan-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-800 disabled:opacity-50"
        >
          <MaterialIcon name="person_add" size={18} />
          {assigning ? 'Adding…' : 'Assign child'}
        </button>
      </SectionCard>
      <SectionCard
        title="Enrolled swimmers"
        icon="groups"
        count={enrolledCount}
        description={
          capacity
            ? `${enrolledCount} of ${capacity} spots filled${overCapacity ? ' · course is full' : ''}`
            : 'No capacity limit set'
        }
      >
        {capacity ? (
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={capacity}
            aria-valuenow={enrolledCount}
            aria-label="Spots filled"
            className="mb-4 h-2 overflow-hidden rounded bg-slate-100"
          >
            <div
              className={cn('h-full', overCapacity ? 'bg-amber-500' : 'bg-cyan-700')}
              style={{ width: `${Math.min(100, Math.round((enrolledCount / capacity) * 100))}%` }}
            />
          </div>
        ) : null}

        {roster.length === 0 ? (
          <EmptyState
            title="No swimmers yet"
            description={`Add a swimmer below, or share code ${formatCourseCodeDisplay(courseCode)} so parents can join.`}
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {roster.map((swimmer) => {
              const fullName = `${swimmer.firstName} ${swimmer.lastName}`.trim()
              const age = swimmer.dateOfBirth ? ageFromDateOfBirth(swimmer.dateOfBirth) : null
              const slot = formatSlotAssignments(swimmer.slotAssignments, swimmer.slotIntervalMinutes)
              const detail = [age != null ? `Age ${age}` : null, slot, `Parent: ${swimmer.parentName}`]
                .filter(Boolean)
                .join(' · ')
              const confirming = confirmRemoveId === swimmer.childId
              return (
                <li key={swimmer.childId} className="interactive-card flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => onNavigate(instructorSwimmerPath(swimmer.childId, { from: selfPath }))}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <ProfileAvatar firstName={swimmer.firstName} lastName={swimmer.lastName} size="sm" />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-slate-900 hover:text-cyan-800">{fullName}</span>
                      <span className="block truncate text-sm text-slate-600">{detail}</span>
                    </span>
                  </button>
                  {swimmer.enrollmentStatus === 'pending' ? <StatusBadge tone="attention">Pending</StatusBadge> : null}
                  {confirming ? (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveId(null)}
                        className="h-8 rounded-lg px-2.5 text-sm font-semibold text-slate-600 hover:bg-white"
                      >
                        Keep
                      </button>
                      <button
                        type="button"
                        disabled={removingId === swimmer.childId}
                        onClick={() => void removeSwimmer(swimmer)}
                        className="h-8 rounded-lg bg-red-600 px-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                      >
                        {removingId === swimmer.childId ? 'Removing…' : 'Remove'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveId(swimmer.childId)}
                      aria-label={`Remove ${fullName} from this course`}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2.5 text-sm font-semibold text-slate-500 hover:bg-white hover:text-red-700"
                    >
                      <MaterialIcon name="person_remove" size={16} />
                      <span className="hidden sm:inline">Remove</span>
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </SectionCard>
    </div>
  )
}
