import { money } from '../../lib/billing'
import type { ReactNode } from 'react'
import {
  COURSE_ACCENT_STYLES,
  type CourseAccentKey,
} from '../../lib/courseAccent'
import { formatSeasonRangeLabel } from '../../lib/courseSchedule'
import { DriftWaves } from '../graphics/DriftWaves'
import { MaterialIcon } from '../ui'
import type { CoursePaymentSchedule } from '../../types/course'
import { courseInstallmentAmounts, normalizePaymentTermsNote } from '../../lib/coursePaymentSchedule'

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
  courseTypeName?: string | null
  /** Omit when the viewer is the instructor. */
  instructor?: string
  seasonStart?: string | null
  seasonEnd?: string | null
  price?: number | null
  currency?: string
  paymentTermsNotes?: string | null
  paymentSchedule?: CoursePaymentSchedule | null
}

export function CourseDetailRows({
  accent,
  schedule,
  location,
  courseTypeName,
  instructor,
  seasonStart,
  seasonEnd,
  price,
  currency,
  paymentTermsNotes,
  paymentSchedule,
}: CourseDetailRowsProps) {
  const iconClass = COURSE_ACCENT_STYLES[accent].detailIconClass
  const seasonLabel = formatSeasonRangeLabel(seasonStart, seasonEnd)
  const installmentAmounts = paymentSchedule ? courseInstallmentAmounts(paymentSchedule, paymentSchedule.totalAmount) : []
  const upfront = paymentSchedule?.stages.reduce((sum, stage, index) => stage.dueRule === 'enrollment' ? sum + (installmentAmounts[index] ?? 0) : sum, 0) ?? 0
  const visiblePaymentTermsNotes = normalizePaymentTermsNote(paymentTermsNotes)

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
      {courseTypeName ? (
        <li className="flex items-start gap-2 text-body-sm text-on-surface-variant">
          <MaterialIcon name="category" size={18} className={`mt-0.5 shrink-0 ${iconClass}`} />
          <span>Course type · {courseTypeName}</span>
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
          <span>{`${money(price, currency ?? 'USD')} per Session`}</span>
        </li>
      ) : null}
      {visiblePaymentTermsNotes ? <li className="flex items-start gap-2 text-body-sm text-on-surface-variant"><MaterialIcon name="notes" size={18} className={`mt-0.5 shrink-0 ${iconClass}`} /><span><strong className="font-medium text-on-surface">Payment notes:</strong> {visiblePaymentTermsNotes}</span></li> : null}
      {paymentSchedule ? <li className="flex items-start gap-2 text-body-sm text-on-surface-variant"><MaterialIcon name="receipt_long" size={18} className={`mt-0.5 shrink-0 ${iconClass}`} /><div className="min-w-0 flex-1 rounded-xl bg-slate-50 p-3"><div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"><p className="font-semibold text-slate-900">Payment schedule</p><p className="font-bold tabular-nums text-slate-900">Estimated total {currency} {paymentSchedule.totalAmount.toFixed(2)}</p></div><div className="mt-2 grid grid-cols-2 gap-2"><div className="rounded-lg bg-white px-3 py-2"><p className="text-xs text-slate-500">Due now</p><p className="font-semibold tabular-nums text-slate-900">{currency} {upfront.toFixed(2)}</p></div><div className="rounded-lg bg-white px-3 py-2"><p className="text-xs text-slate-500">Later</p><p className="font-semibold tabular-nums text-slate-900">{currency} {(paymentSchedule.totalAmount-upfront).toFixed(2)}</p></div></div><ol className="mt-2 divide-y divide-slate-200">{paymentSchedule.stages.map((stage,index) => {
        const amount = installmentAmounts[index] ?? 0
        const timing = stage.dueRule === 'enrollment' ? 'Due now' : stage.daysBefore === 0 ? 'On the first day of the Course' : `${stage.daysBefore} day${stage.daysBefore === 1 ? '' : 's'} before the Course starts`
        return <li key={`${stage.name}-${index}`} className="flex items-center justify-between gap-3 py-2"><span className="min-w-0"><strong className="block font-medium text-slate-900">Payment {index + 1}{paymentSchedule.kind === 'percent' ? ` · ${stage.value}%` : ''}</strong><span className="text-xs text-slate-600">{timing}</span></span><span className="shrink-0 font-semibold tabular-nums text-slate-900">{currency} {amount.toFixed(2)}</span></li>
      })}</ol><p className="mt-1 text-xs text-slate-500">Estimate based on {paymentSchedule.estimatedSessionCount} scheduled Session{paymentSchedule.estimatedSessionCount === 1 ? '' : 's'} at the current per-Session price. This plan is separate from booking payments.</p></div></li> : null}
    </ul>
  )
}

export function CoursePaymentScheduleSummary({ paymentSchedule, currency = 'USD', paymentTermsNotes }: { paymentSchedule?: CoursePaymentSchedule | null; currency?: string; paymentTermsNotes?: string | null }) {
  const amounts = paymentSchedule ? courseInstallmentAmounts(paymentSchedule, paymentSchedule.totalAmount) : []
  const upfront = paymentSchedule?.stages.reduce((sum, stage, index) => stage.dueRule === 'enrollment' ? sum + (amounts[index] ?? 0) : sum, 0) ?? 0
  const visiblePaymentTermsNotes = normalizePaymentTermsNote(paymentTermsNotes)
  if (!paymentSchedule && !visiblePaymentTermsNotes) return null
  return <div className="border-t border-outline-variant/40 pt-3 text-sm text-on-surface-variant">
    {visiblePaymentTermsNotes ? <p className="mb-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-lg border-l-4 border-sky-600 bg-sky-50 px-3 py-2"><strong className="text-sky-800">Payment notes</strong><span>{visiblePaymentTermsNotes}</span></p> : null}
    {paymentSchedule ? <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="font-semibold text-slate-900">Payment schedule</p>
        <p className="font-bold tabular-nums text-slate-900">Estimated total {currency} {paymentSchedule.totalAmount.toFixed(2)}</p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-slate-50 px-3 py-2"><p className="text-xs text-slate-500">Due now</p><p className="font-semibold tabular-nums text-slate-900">{currency} {upfront.toFixed(2)}</p></div>
        <div className="rounded-xl bg-slate-50 px-3 py-2"><p className="text-xs text-slate-500">Later</p><p className="font-semibold tabular-nums text-slate-900">{currency} {(paymentSchedule.totalAmount-upfront).toFixed(2)}</p></div>
      </div>
      <ol className="mt-3 divide-y divide-slate-100">{paymentSchedule.stages.map((stage,index) => {
        const timing = stage.dueRule === 'enrollment' ? 'Due now' : stage.daysBefore === 0 ? 'On the first day of the Course' : `${stage.daysBefore} day${stage.daysBefore === 1 ? '' : 's'} before the Course starts`
        return <li key={`${stage.name}-${index}`} className="flex items-center justify-between gap-3 py-2.5"><span className="min-w-0"><strong className="block font-medium text-slate-900">Payment {index + 1}{paymentSchedule.kind === 'percent' ? ` · ${stage.value}%` : ''}</strong><span className="text-xs text-slate-600">{timing}</span></span><span className="shrink-0 font-semibold tabular-nums text-slate-900">{currency} {(amounts[index] ?? 0).toFixed(2)}</span></li>
      })}</ol>
      <p className="mt-2 text-xs text-slate-500">Estimate based on {paymentSchedule.estimatedSessionCount} scheduled Session{paymentSchedule.estimatedSessionCount === 1 ? '' : 's'} at the current per-Session price. This plan is separate from booking payments.</p>
    </div> : null}
  </div>
}
