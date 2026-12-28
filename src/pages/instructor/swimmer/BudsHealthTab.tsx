import type { DeckFitness } from '../../../lib/api/budsClearance'
import type { InstructorHealthDay } from '../../../lib/api/instructorStudent'
import { MIN_SLEEP_HOURS } from '../../../lib/budsFitness'
import { parseDateOnlyParts } from '../../../lib/dateOnly'
import { getDeckClearanceState, type DeckClearanceStatus } from '../../../utils/healthClearance'
import { BudsReportExportCard } from '../../../components/instructor/BudsReportExportCard'
import { MaterialIcon, StatusBadge } from '../../../components/ui'
import { cn } from '../../../lib/cn'

interface BudsHealthTabProps {
  childId: string
  todayFitness: DeckFitness | null
  healthDays: InstructorHealthDay[]
  onOpenSubmission: (submissionId: string) => void
}

const BANNER_STYLES: Record<DeckClearanceStatus | 'NONE', string> = {
  CLEARED: 'bg-emerald-700 text-white',
  BARRED: 'bg-red-600 text-white',
  FORM_PENDING: 'bg-amber-400 text-amber-950',
  CAUTION: 'bg-amber-400 text-amber-950',
  UNKNOWN: 'bg-slate-700 text-white',
  NONE: 'bg-slate-700 text-white',
}

function dayLabel(dateKey: string): string {
  const parts = parseDateOnlyParts(dateKey)
  if (!parts) return dateKey
  return new Date(parts.year, parts.month - 1, parts.day).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function signedTime(iso: string | null): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return `Signed ${date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
}

function dayFlags(day: InstructorHealthDay): string[] {
  const flags: string[] = []
  if (day.illness) flags.push(day.illness)
  if (day.sleepHours != null && day.sleepHours < MIN_SLEEP_HOURS) flags.push('Low sleep')
  return flags
}

export function BudsHealthTab({ childId, todayFitness, healthDays, onOpenSubmission }: BudsHealthTabProps) {
  const clearance = todayFitness
    ? getDeckClearanceState({ formPending: todayFitness.status === 'MISSING' }, todayFitness)
    : null
  const bannerStyle = BANNER_STYLES[clearance?.status ?? 'NONE']

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-label="Today's status"
        className={cn('flex items-start gap-4 rounded-2xl p-4 sm:p-5 shadow-sm', bannerStyle)}
      >
        <MaterialIcon name={clearance?.icon ?? 'event_available'} size={32} className="shrink-0" />
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider opacity-80">Today</p>
          <p className="text-xl font-extrabold uppercase tracking-wide">
            {clearance?.label ?? 'No check-in due'}
          </p>
          <p className="mt-1 text-sm opacity-90">
            {clearance?.detail ?? 'This student has no session with a daily check-in today.'}
          </p>
        </div>
      </section>

      <BudsReportExportCard childId={childId} />

      <section aria-labelledby="intake-logs-title" className="rounded-2xl border border-slate-100 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-2 px-5 pt-5">
          <h2 id="intake-logs-title" className="text-lg font-bold text-slate-900">
            Recent intake logs
          </h2>
          <span className="text-sm text-slate-500">{healthDays.length}</span>
        </div>

        {healthDays.length === 0 ? (
          <p className="px-5 pb-5 pt-2 text-sm text-slate-500">No daily check-ins yet.</p>
        ) : (
          <>
            <div
              aria-hidden
              className="mt-4 hidden grid-cols-[minmax(0,1.6fr)_1fr_1fr_minmax(0,1.4fr)_auto] gap-3 border-y border-slate-100 bg-slate-50 px-5 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500 sm:grid"
            >
              <span>Date</span>
              <span>Sleep</span>
              <span>Last meal</span>
              <span>Status</span>
              <span className="w-12" />
            </div>
            <ul className="mt-3 divide-y divide-slate-100 border-t border-slate-100 sm:mt-0 sm:border-t-0">
              {healthDays.map((day) => {
                const flags = dayFlags(day)
                const flagged = flags.length > 0
                return (
                  <li key={day.date}>
                    <button
                      type="button"
                      onClick={() => onOpenSubmission(day.submissionId)}
                      className="grid w-full grid-cols-2 items-center gap-x-3 gap-y-1.5 px-5 py-3 text-left hover:bg-slate-50 sm:grid-cols-[minmax(0,1.6fr)_1fr_1fr_minmax(0,1.4fr)_auto]"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-slate-900">{dayLabel(day.date)}</span>
                        <span className="block text-xs text-slate-500">{signedTime(day.signedAt)}</span>
                      </span>
                      <span className="text-sm text-slate-700">
                        <span className="text-xs text-slate-500 sm:hidden">Sleep </span>
                        {day.sleepHours != null ? `${day.sleepHours} hrs` : '—'}
                      </span>
                      <span className="text-sm text-slate-700">
                        <span className="text-xs text-slate-500 sm:hidden">Meal </span>
                        {day.mealLabel ?? '—'}
                      </span>
                      <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <StatusBadge tone={flagged ? 'attention' : 'positive'}>{flagged ? 'Flagged' : 'Cleared'}</StatusBadge>
                        {flags.map((flag) => (
                          <span key={flag} className="text-xs text-amber-900">
                            {flag}
                          </span>
                        ))}
                      </span>
                      <span className="hidden items-center justify-end gap-0.5 text-sm font-semibold text-sky-700 sm:inline-flex sm:w-12">
                        View
                        <MaterialIcon name="chevron_right" size={18} />
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </section>
    </div>
  )
}
