import type { ReactNode } from 'react'
import { COURSE_ACCENT_STYLES, type CourseAccentKey } from '../../lib/courseAccent'
import { DriftWaves } from '../graphics/DriftWaves'

interface CompactCourseHeaderProps {
  accent: CourseAccentKey
  title: string
  aside?: ReactNode
  wavePhase?: number
}

export function CompactCourseHeader({ accent, title, aside, wavePhase = 0 }: CompactCourseHeaderProps) {
  const style = COURSE_ACCENT_STYLES[accent]

  return (
    <div className="relative overflow-hidden px-4 py-2 text-white" style={{ background: style.gradient }}>
      <DriftWaves align="end" colors={style.waveLayers} deep phase={wavePhase} />
      <div className="relative z-10 flex min-h-5 items-center justify-between gap-2">
        <h3 className="min-w-0 truncate text-sm font-bold" title={title}>{title}</h3>
        {aside}
      </div>
    </div>
  )
}
