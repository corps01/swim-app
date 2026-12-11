import { LoadingSkeleton } from '../ui/LoadingSkeleton'
import type { CourseAccentKey } from '../../lib/courseAccent'
import { CompactCourseHeader } from './CompactCourseHeader'
import { MaterialIcon, ProfileAvatar } from '../ui'

export interface CourseOverviewSwimmer {
  id: string
  name: string
  shortName?: string
}

interface CourseOverviewCardProps {
  accent: CourseAccentKey
  title: string
  status?: 'active' | 'pending'
  activeLabel?: string
  courseType?: string | null
  /** Omit when the viewer is the instructor. */
  instructor?: string
  /** Omit on parent cards when each student row carries its own time. */
  schedule?: string
  scheduleLabel?: string
  /** Small line under the schedule (e.g. why the course is missing from Today). */
  scheduleNote?: string
  location: string
  season: string | null
  wavePhase?: number
  /** The viewer's own students, one row each (parent view). */
  swimmers?: CourseOverviewSwimmer[]
  /** Roster size as a single row (instructor view). */
  swimmerCount?: number
  rosterStatus?: 'loading' | 'unavailable'
  /** Instructor roster preview for courses with fewer than five students. */
  rosterPreview?: CourseOverviewSwimmer[]
  onOpen: () => void
}

export function CourseOverviewCard({
  accent,
  title,
  status = 'active',
  activeLabel = 'Active',
  courseType,
  instructor,
  schedule,
  scheduleLabel = 'Course schedule',
  scheduleNote,
  location,
  season,
  wavePhase = 0,
  swimmers = [],
  swimmerCount,
  rosterStatus,
  rosterPreview = [],
  onOpen,
}: CourseOverviewCardProps) {
  const seasonText = season?.replace(/^Season:\s*/, '') || 'Season dates not set'
  const isInstructorCard = swimmerCount != null || Boolean(rosterStatus)
  const previewNames = rosterPreview.slice(0, 2).map((swimmer) => swimmer.shortName || swimmer.name).join(', ')
  const remainingPreviewCount = rosterPreview.length - 2

  return (
    <article className="interactive-card overflow-hidden rounded-xl border border-outline-variant/25 bg-surface-container-lowest shadow-[0_8px_24px_-8px_rgba(8,145,178,0.16)]">
      <button type="button" className="block w-full text-left" onClick={onOpen} aria-label={`Open ${title}`}>
        <CompactCourseHeader
          accent={accent}
          title={title}
          wavePhase={wavePhase}
          aside={(
            <span className="shrink-0 rounded-md bg-black/25 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white">
              {status === 'pending' ? 'Pending' : activeLabel}
            </span>
          )}
        />

        <div className={`flex flex-col bg-surface-container-lowest ${isInstructorCard ? 'p-4' : 'p-5'}`}>
          {instructor ? <p className="text-sm text-slate-600">Instructor {instructor}</p> : null}
          {courseType ? <p className="mb-2 inline-flex w-fit max-w-full items-center rounded-full bg-primary-fixed/40 px-2 py-0.5 text-xs font-medium text-primary">{courseType}</p> : null}
          <div className={`${isInstructorCard ? '' : 'mt-4'} grid gap-3 rounded-lg bg-slate-50 p-3 text-sm ${schedule ? 'sm:grid-cols-2' : ''}`}>
            {schedule ? (
              <div>
                <p className="flex items-center gap-1.5 font-semibold text-slate-600">
                  <MaterialIcon name="schedule" size={16} /> {scheduleLabel}
                </p>
                <p className="mt-1 text-slate-900">{schedule}</p>
                {scheduleNote ? <p className="mt-1 text-xs text-slate-500">{scheduleNote}</p> : null}
              </div>
            ) : null}
            <div>
              <p className="flex items-center gap-1.5 font-semibold text-slate-600">
                <MaterialIcon name="location_on" size={16} /> Location
              </p>
              <p className="mt-1 text-slate-900">{location}</p>
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500">{isInstructorCard && season ? `Season · ${seasonText}` : seasonText}</p>
          {rosterStatus === 'loading' ? (
            <LoadingSkeleton label="Loading course student count" className="mt-3 block" inline>
              <span className="flex items-center gap-2">
                <span className="size-8 rounded-lg bg-aqua-mist" />
                <span className="h-4 w-24 rounded-lg bg-aqua-mist-strong" />
              </span>
            </LoadingSkeleton>
          ) : rosterStatus === 'unavailable' ? <p className="mt-3 text-xs text-on-surface-variant">Student count unavailable</p>
            : swimmerCount != null ? (
            rosterPreview.length > 0 ? (
              <div className="mt-3 flex min-w-0 items-center gap-3">
                <span className="flex shrink-0 -space-x-1.5">
                  {rosterPreview.map((swimmer) => (
                    <span key={swimmer.id} role="img" aria-label={swimmer.name} title={swimmer.name}>
                      <ProfileAvatar name={swimmer.name} size="sm" className="ring-2 ring-white" />
                    </span>
                  ))}
                </span>
                <span className="min-w-0 truncate text-xs font-semibold text-slate-600">
                  {previewNames}{remainingPreviewCount > 0 ? ` +${remainingPreviewCount}` : ''}
                </span>
              </div>
            ) : <p className="mt-3 text-xs font-semibold text-slate-600">
              {swimmerCount === 0 ? 'No students yet' : `${swimmerCount} students`}
            </p>
          ) : null}
          {swimmers.length > 0 ? (
            <div className="mt-4">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                Students
              </p>
              <div className="flex flex-wrap gap-2">
                {swimmers.map((swimmer) => {
                  const [firstName = '', ...lastNames] = swimmer.name.trim().split(/\s+/)
                  return (
                    <span
                      key={swimmer.id}
                      className="inline-flex min-h-9 max-w-full items-center gap-2 rounded-full bg-surface-container-lowest px-3 py-1.5 text-label-sm text-on-surface-variant shadow-[0_2px_8px_rgba(11,37,69,0.06)]"
                    >
                      <ProfileAvatar firstName={firstName} lastName={lastNames.join(' ')} size="xs" />
                      <span className="min-w-0 truncate font-bold text-on-surface">{swimmer.name}</span>
                    </span>
                  )
                })}
              </div>
            </div>
          ) : null}
        </div>
      </button>
    </article>
  )
}

