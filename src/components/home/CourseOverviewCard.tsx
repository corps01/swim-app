import { useStudentWords } from '../../contexts/useStudentWords'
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
  const words = useStudentWords()
  const seasonText = season?.replace(/^Season:\s*/, '') || 'Season dates not set'
  const previewNames = rosterPreview.slice(0, 2).map((swimmer) => swimmer.shortName || swimmer.name).join(', ')
  const remainingPreviewCount = rosterPreview.length - 2

  const Overview = onOpen ? 'button' : 'div'
  const renderCard = (menuHandlers?: Pick<HTMLAttributes<HTMLElement>, 'onContextMenu' | 'onKeyDown'>) => (
    <article className={`min-w-0`} {...menuHandlers}>
      <Overview type={onOpen ? 'button' : undefined} className={`block w-full rounded-lg text-left ${onOpen ? 'interactive-card' : ''}`} onClick={onOpen} aria-label={onOpen ? `Open ${title}` : undefined}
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

        <div className="mt-1 flex flex-col gap-1 text-sm text-slate-600">
          {instructor || courseType ? <p>{[instructor, courseType].filter(Boolean).join(' · ')}</p> : null}
          {schedule ? (
            <p className="flex items-start gap-1.5">
              <MaterialIcon name="schedule" size={16} className="mt-0.5 shrink-0" />
              <span className="min-w-0">
                <span className="sr-only">{scheduleLabel}: </span>
                <span className="whitespace-pre-line text-slate-900">{schedule}</span>
                {scheduleNote ? <span className="block text-xs text-slate-500">{scheduleNote}</span> : null}
              </span>
            </p>
          ) : null}
          <p className="flex items-start gap-1.5">
            <MaterialIcon name="location_on" size={16} className="mt-0.5 shrink-0" />
            <span className="min-w-0 text-slate-900"><span className="sr-only">Location: </span>{location}</span>
          </p>
          <p className="flex items-start gap-1.5">
            <MaterialIcon name="date_range" size={16} className="mt-0.5 shrink-0" />
            <span className="min-w-0"><span className="sr-only">Season: </span>{seasonText}</span>
          </p>
          {rosterStatus === 'loading' ? (
            <LoadingSkeleton label={`Loading course ${words.one} count`} className="mt-1 block" inline>
              <span className="flex items-center gap-2">
                <span className="size-8 rounded-lg bg-aqua-mist" />
                <span className="h-4 w-24 rounded-lg bg-aqua-mist-strong" />
              </span>
            </LoadingSkeleton>
          ) : rosterStatus === 'unavailable' ? <p className="mt-1 text-xs text-on-surface-variant">{words.One} count unavailable</p>
            : swimmerCount != null ? (
            rosterPreview.length > 0 ? (
              <div className="mt-1 flex min-w-0 items-center gap-3">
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
            ) : <p className="mt-1 text-xs font-semibold text-slate-600">
              {swimmerCount === 0 ? `No ${words.many} yet` : words.count(swimmerCount)}
            </p>
          ) : null}
        </div>
      </Overview>
      {swimmers.length > 0 && (
        <ul aria-label={`${words.Many} in this course`} className="mt-1">
          {swimmers.map(student => (
            <li key={student.id} className="flex min-w-0 items-center gap-2">
              <ActionButton variant="ghost" size="sm" onClick={student.onOpen}
                aria-label={`View ${student.name}’s course details`}
                leadingIcon={<ProfileAvatar name={student.name} size="xs" />}
                className="-ml-4 min-w-0 flex-1 text-left [&>span]:justify-start">
                <span className="break-words">{student.name}</span>
              </ActionButton>
              <StatusBadge tone={student.pending ? 'attention' : 'positive'}>{student.pending ? 'Pending' : 'Enrolled'}</StatusBadge>
            </li>
          ))}
        </ul>
      )}
      {onEdit ? (
        <div className="-ml-4">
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

