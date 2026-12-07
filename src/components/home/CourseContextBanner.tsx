import type { ReactNode } from 'react'
import {
  COURSE_ACCENT_STYLES,
  type CourseAccentKey,
} from '../../lib/courseAccent'
import { formatSeasonRangeLabel } from '../../lib/courseSchedule'
import { DriftWaves } from '../graphics/DriftWaves'
import { MaterialIcon } from '../ui'

interface CourseContextBannerProps {
  accent: CourseAccentKey
  title: string
  /** Small uppercase pill (e.g. course code or “Course”) */
  pill?: string
  subtitle?: string
  /** Right-side slot (e.g. stat chip) */
  aside?: ReactNode
  children?: ReactNode
  className?: string
  /** Rotating accent shapes behind the header. */
  driftWaves?: boolean
  /** Offsets the accent loop when several cards are on screen. */
  wavePhase?: number
  /** Short title strip for list cards. */
  compact?: boolean
}

export function CourseContextBanner({
  accent,
  title,
  pill,
  subtitle,
  aside,
  children,
  className,
  driftWaves = false,
  wavePhase = 0,
  compact = false,
}: CourseContextBannerProps) {
  const style = COURSE_ACCENT_STYLES[accent]

  return (
    <div
      className={`overflow-hidden rounded-xl shadow-[0_4px_20px_-2px_rgba(15,23,42,0.12)] ${className ?? ''}`}
    >
      <div className={`relative overflow-hidden text-white ${compact ? 'px-3.5 py-2.5' : 'p-4'}`} style={{ background: style.gradient }}>
        <DriftWaves
          align="end"
          colors={driftWaves ? undefined : style.waveLayers}
          deep={!driftWaves}
          phase={wavePhase}
        />
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {pill ? (
              <div
                className="mb-1.5 inline-flex items-center rounded-full border border-white/25 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider"
                style={{ backgroundColor: style.pillBg, color: style.pillText }}
              >
                {pill}
              </div>
            ) : null}
            <h3 className={compact ? 'truncate text-headline-sm font-extrabold leading-tight' : 'text-headline-md font-extrabold leading-tight'}>{title}</h3>
            {subtitle ? <p className="mt-0.5 text-body-sm text-white/85">{subtitle}</p> : null}
          </div>
          {aside ? <div className="shrink-0">{aside}</div> : null}
        </div>
      </div>
      {children ? (
        <div className="border-t border-outline-variant/15 bg-surface-container-lowest p-3">
          {children}
        </div>
      ) : null}
    </div>
  )
}

interface CourseDetailRowsProps {
  accent: CourseAccentKey
  schedule?: string
  location?: string
  /** Omit when the viewer is the instructor. */
  instructor?: string
  seasonStart?: string | null
  seasonEnd?: string | null
  price?: number | null
  currency?: string
  paymentTermsNotes?: string | null
}

export function CourseDetailRows({
  accent,
  schedule,
  location,
  instructor,
  seasonStart,
  seasonEnd,
  price,
  currency,
  paymentTermsNotes,
}: CourseDetailRowsProps) {
  const iconClass = COURSE_ACCENT_STYLES[accent].detailIconClass
  const seasonLabel = formatSeasonRangeLabel(seasonStart, seasonEnd)

  return (
    <ul className="flex flex-col gap-2">
      {schedule ? (
        <li className="flex items-start gap-2 text-body-sm text-on-surface-variant">
          <MaterialIcon name="schedule" size={18} className={`mt-0.5 shrink-0 ${iconClass}`} />
          <span>{schedule}</span>
        </li>
      ) : null}
      {location ? (
        <li className="flex items-start gap-2 text-body-sm text-on-surface-variant">
          <MaterialIcon name="location_on" size={18} className={`mt-0.5 shrink-0 ${iconClass}`} />
          <span>{location}</span>
        </li>
      ) : null}
      {seasonLabel ? (
        <li className="flex items-start gap-2 text-body-sm text-on-surface-variant">
          <MaterialIcon name="date_range" size={18} className={`mt-0.5 shrink-0 ${iconClass}`} />
          <span>{seasonLabel}</span>
        </li>
      ) : null}
      {instructor ? (
        <li className="flex items-start gap-2 text-body-sm text-on-surface-variant">
          <MaterialIcon name="person" size={18} className={`mt-0.5 shrink-0 ${iconClass}`} />
          <span>{instructor}</span>
        </li>
      ) : null}
      {price != null ? (
        <li className="flex items-start gap-2 text-body-sm text-on-surface-variant">
          <MaterialIcon name="attach_money" size={18} className={`mt-0.5 shrink-0 ${iconClass}`} />
          <span>{`${price.toFixed(2)} ${currency}`}{paymentTermsNotes ? ` (${paymentTermsNotes})` : ''}</span>
        </li>
      ) : null}
    </ul>
  )
}
