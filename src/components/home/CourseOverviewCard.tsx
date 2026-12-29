import type { HTMLAttributes } from 'react'
import { LoadingSkeleton } from '../ui/LoadingSkeleton'
import type { CourseAccentKey } from '../../lib/courseAccent'
import { CompactCourseHeader } from './CompactCourseHeader'
import { MaterialIcon, ProfileAvatar, StatusBadge } from '../ui'
import { ActionButton } from '../ui/ActionButton'
import { RecordContextMenu } from '../ui/RecordContextMenu'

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
  /** The viewer's own students, one row each (parent view). */
  swimmers?: (CourseOverviewSwimmer & { onOpen: () => void; pending: boolean })[]
  /** Roster size as a single row (instructor view). */
  swimmerCount?: number
  rosterStatus?: 'loading' | 'unavailable'
  /** Instructor roster preview for courses with fewer than five students. */
  rosterPreview?: CourseOverviewSwimmer[]
  onOpen?: () => void
  onEdit?: () => void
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
  swimmers = [],
  swimmerCount,
  rosterStatus,
  rosterPreview = [],
  onOpen,
  onEdit,
}: CourseOverviewCardProps) {
  const seasonText = season?.replace(/^Season:\s*/, '') || 'Season dates not set'
  const isInstructorCard = swimmerCount != null || Boolean(rosterStatus)
  const previewNames = rosterPreview.slice(0, 2).map((swimmer) => swimmer.shortName || swimmer.name).join(', ')
  const remainingPreviewCount = rosterPreview.length - 2

  const Overview = onOpen ? 'button' : 'div'
  const renderCard = (menuHandlers?: Pick<HTMLAttributes<HTMLElement>, 'onContextMenu' | 'onKeyDown'>) => (
    <article className={`interactive-card overflow-hidden rounded-xl border border-outline-variant/25 bg-surface-container-lowest shadow-sm ${onEdit ? 'flex flex-col' : ''}`} {...menuHandlers}>
      <Overview type={onOpen ? 'button' : undefined} className="block w-full flex-1 content-start text-left" onClick={onOpen} aria-label={onOpen ? `Open ${title}` : undefined}
        data-record-context-trigger={onEdit ? '' : undefined}>
        <CompactCourseHeader
          accent={accent}
          title={title}
          aside={!swimmers.length && (
            <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
              {status === 'pending' ? 'Pending' : activeLabel}
            </span>
          )}
        />

        <div className="flex flex-col bg-surface-container-lowest p-4">
          {instructor ? <p className="text-sm text-slate-600">Instructor {instructor}</p> : null}
          {courseType ? <p className="mb-2 inline-flex w-fit max-w-full items-center rounded-full bg-primary-fixed/40 px-2 py-0.5 text-xs font-medium text-primary">{courseType}</p> : null}
          <div className={`${isInstructorCard ? '' : 'mt-2'} grid gap-3 rounded-lg bg-slate-50 p-3 text-sm ${schedule ? 'sm:grid-cols-2' : ''}`}>
            {schedule ? (
              <div>
                <p className="flex items-center gap-1.5 font-semibold text-slate-600">
                  <MaterialIcon name="schedule" size={16} /> {scheduleLabel}
                </p>
                <p className="mt-1 whitespace-pre-line text-slate-900">{schedule}</p>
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
          <p className="mt-2 text-xs text-slate-500">{season ? `Season · ${seasonText}` : seasonText}</p>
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
        </div>
      </Overview>
      {swimmers.length > 0 && (
        <ul aria-label="Students in this course" className="divide-y divide-border border-t border-border px-3 py-1">
          {swimmers.map(student => (
            <li key={student.id} className="flex min-w-0 items-center gap-2 py-1">
              <ActionButton variant="ghost" size="sm" onClick={student.onOpen}
                aria-label={`View ${student.name}’s course details`}
                leadingIcon={<ProfileAvatar name={student.name} size="xs" />}
                className="min-w-0 flex-1 text-left [&>span]:justify-start">
                <span className="break-words">{student.name}</span>
              </ActionButton>
              <StatusBadge tone={student.pending ? 'attention' : 'positive'}>{student.pending ? 'Pending' : 'Enrolled'}</StatusBadge>
            </li>
          ))}
        </ul>
      )}
      {onEdit ? (
        <div className="flex justify-end border-t border-outline-variant/25 px-2 py-1">
          <ActionButton variant="ghost" size="sm" aria-label={`Edit course: ${title}`} onClick={onEdit}
            leadingIcon={<MaterialIcon name="edit" size={18} />}>
            Edit course
          </ActionButton>
        </div>
      ) : null}
    </article>
  )

  if (!onEdit || !onOpen) return renderCard()

  return (
    <RecordContextMenu label={title} actions={[
      { label: 'Open course', icon: 'open_in_new', onSelect: onOpen },
      { label: 'Edit course', icon: 'edit', onSelect: onEdit },
    ]}>
      {renderCard}
    </RecordContextMenu>
  )
}

