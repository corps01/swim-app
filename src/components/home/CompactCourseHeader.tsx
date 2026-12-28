import type { ReactNode } from 'react'
import { COURSE_ACCENT_STYLES, type CourseAccentKey } from '../../lib/courseAccent'

interface CompactCourseHeaderProps {
  accent: CourseAccentKey
  title: string
  aside?: ReactNode
}

/** Course name with a small color marker, so color identifies the course without shouting. */
export function CompactCourseHeader({ accent, title, aside }: CompactCourseHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-3 px-4 pt-4">
      <div className="flex min-w-0 items-start gap-2.5">
        <span aria-hidden className="mt-1.5 size-3 shrink-0 rounded" style={{ background: COURSE_ACCENT_STYLES[accent].solid }} />
        <h3 className="min-w-0 break-words text-base font-bold text-slate-900">{title}</h3>
      </div>
      {aside}
    </div>
  )
}
