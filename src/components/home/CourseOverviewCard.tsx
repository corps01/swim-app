import type { CourseAccentKey } from '../../lib/courseAccent'
import { CompactCourseHeader } from './CompactCourseHeader'
import { MaterialIcon, ProfileAvatar } from '../ui'

export interface CourseOverviewSwimmer {
  id: string
  name: string
}

interface CourseOverviewCardProps {
  accent: CourseAccentKey
  title: string
  status?: 'active' | 'pending'
  activeLabel?: string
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
  onOpen: () => void
  /** Instructor-only secondary action shown below the course card. */
  onEdit?: () => void
  editLabel?: string
}

export function CourseOverviewCard({
  accent,
  title,
  status = 'active',
  activeLabel = 'Active',
  instructor,
  schedule,
  scheduleLabel = 'Course schedule',
  scheduleNote,
  location,
  season,
  wavePhase = 0,
  swimmers = [],
  swimmerCount,
  onOpen,
  onEdit,
  editLabel = 'Edit course',
}: CourseOverviewCardProps) {
  const seasonText = season?.replace(/^Season:\s*/, '') || 'Season dates not set'

  return (
    <article className="interactive-card overflow-hidden rounded-xl border border-outline-variant/25 bg-surface-container-lowest shadow-[0_8px_24px_-8px_rgba(8,145,178,0.16)]">
      <button type="button" className="block w-full text-left" onClick={onOpen} aria-label={`Open ${title}`}>
        <CompactCourseHeader
          accent={accent}
          title={title}
          wavePhase={wavePhase}
          aside={(
            <span className="shrink-0 rounded-md bg-white/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white">
              {status === 'pending' ? 'Pending' : activeLabel}
            </span>
          )}
        />

        <div className="flex flex-col bg-surface-container-lowest p-5">
          {instructor ? <p className="text-sm text-slate-600">Instructor {instructor}</p> : null}
          <div className={`mt-4 grid gap-3 rounded-lg bg-slate-50 p-3 text-sm ${schedule ? 'sm:grid-cols-2' : ''}`}>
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
          <p className="mt-2 text-xs text-slate-500">{seasonText}</p>
          {swimmerCount != null ? (
            <p className="mt-3 text-xs font-semibold text-slate-600">
              {swimmerCount === 1 ? '1 student' : `${swimmerCount} students`} enrolled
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
                      className="inline-flex min-h-9 max-w-full items-center gap-2 rounded-full bg-surface-container-lowest px-3 py-1.5 text-label-sm text-on-surface-variant shadow-[0_2px_8px_rgba(0,100,124,0.06)]"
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
      {onEdit ? (
        <div className="flex justify-end border-t border-outline-variant/25 px-5 py-3">
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-teal-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2"
          >
            <MaterialIcon name="edit" size={17} />
            {editLabel}
          </button>
        </div>
      ) : null}
    </article>
  )
}

