import type { AgendaSession } from '../../lib/api/agenda'
import { greetingForTimeZone } from '../../lib/agendaSessionTiming'
import { MaterialIcon } from '../ui'
import { useBranding } from '../../contexts/BrandingContext'

interface InstructorAgendaHeroCardProps {
  instructorName: string
  timeZone: string
  sessions: AgendaSession[]
  loading?: boolean
  compact?: boolean
  dateLabel?: string
  metrics?: ReturnType<typeof agendaMetrics>
  facilityLabel: string
}

function agendaMetrics(sessions: AgendaSession[]) {
  const swimmerIds = new Set<string>()
  const alertedIds = new Set<string>()

  for (const session of sessions) {
    for (const swimmer of session.swimmers) {
      swimmerIds.add(swimmer.childId)
      if (swimmer.hasHealthAlert) alertedIds.add(swimmer.childId)
    }
  }

  return {
    sessionCount: sessions.length,
    swimmerCount: swimmerIds.size,
    safetyFlags: alertedIds.size,
  }
}

export function InstructorAgendaHeroCard({
  instructorName,
  timeZone,
  sessions,
  facilityLabel,
  loading = false,
  dateLabel,
  compact = false,
  metrics: metricsOverride,
}: InstructorAgendaHeroCardProps) {
  const firstName = instructorName.trim().split(/\s+/)[0] ?? 'Instructor'
  const { branding } = useBranding()
  const greeting = greetingForTimeZone(timeZone)
  const metrics = metricsOverride ?? agendaMetrics(sessions)

  return (
    <div className={`relative overflow-hidden rounded-2xl bg-surface-container-lowest ${compact ? 'p-3 sm:p-4' : 'p-card-padding'} shadow-[0_4px_16px_-2px_rgba(8,145,178,0.08),0_2px_6px_-1px_rgba(15,23,42,0.04)]`}>
      <div
        className="pointer-events-none absolute -right-12 -top-12 size-44 rounded-full bg-primary-fixed/20 blur-2xl"
        aria-hidden
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="agenda-wave-box">
          <div className="agenda-wave" />
          <div className="agenda-wave agenda-wave-two" />
          <div className="agenda-wave agenda-wave-three" />
        </div>
      </div>

      {compact ? <div className="relative z-10 min-w-0">
          <h2 className="text-lg font-bold tracking-tight text-on-surface">{greeting}, Instructor {firstName}</h2>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-on-surface-variant" aria-label="Selected day totals">
          <span>{dateLabel}</span>
          <span><strong className="text-on-surface">{loading ? '—' : metrics.sessionCount}</strong> Sessions</span>
          <span><strong className="text-on-surface">{loading ? '—' : metrics.swimmerCount}</strong> {branding.studentTermPlural}</span>
          <span className={metrics.safetyFlags > 0 ? 'font-semibold text-red-800' : ''}><strong>{loading ? '—' : metrics.safetyFlags}</strong> {metrics.safetyFlags === 1 ? 'alert' : 'alerts'}</span>
          {facilityLabel !== 'Your schedule' && <span>{facilityLabel}</span>}
        </div>
      </div> : <div className="relative z-10 flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1 truncate text-label-sm text-primary">
            <MaterialIcon name="location_on" size={16} className="shrink-0" />
            <span className="truncate">{facilityLabel}</span>
          </span>
          {!compact && !loading && sessions.length > 0 ? (
            <span className="hidden shrink-0 items-center gap-1 rounded-full bg-secondary-fixed/50 sm:inline-flex px-2.5 py-0.5 text-label-sm font-semibold text-on-secondary-fixed-variant">
              <span className="size-1.5 animate-pulse rounded-full bg-secondary" aria-hidden />
              Scheduled Sessions
            </span>
          ) : null}
        </div>

        <h2 className={`mt-0.5 font-bold tracking-tight text-on-surface ${compact ? 'text-xl' : 'text-headline-lg-mobile'}`}>
          {greeting}, Instructor {firstName}
        </h2>

        {dateLabel && <p className="text-sm text-on-surface-variant">{dateLabel}</p>}

        <div className={`flex items-center gap-2 rounded-xl bg-surface-container-low/70 p-2.5 ${compact ? 'mt-2' : 'mt-3 pt-3'}`}>
          <MetricCell icon="class" label="Sessions" value={loading ? '—' : metrics.sessionCount} />
          <Divider />
          <MetricCell icon="groups" label={branding.studentTermPlural} value={loading ? '—' : metrics.swimmerCount} variant="fixed" />
          <Divider />
          <MetricCell
            icon="health_and_safety"
            label="Alerts"
            value={loading ? '—' : metrics.safetyFlags}
            variant="alert"
          />
        </div>
      </div>}
    </div>
  )
}

function Divider() {
  return <div className="h-6 w-px bg-outline-variant/30" aria-hidden />
}

function MetricCell({
  icon,
  label,
  value,
  variant = 'default',
}: {
  icon: string
  label: string
  value: number | string
  variant?: 'default' | 'fixed' | 'alert'
}) {
  const iconWrap =
    variant === 'fixed'
      ? 'bg-primary-fixed text-on-primary-fixed-variant'
      : variant === 'alert'
        ? 'bg-tertiary-fixed text-tertiary'
        : 'bg-primary/10 text-primary'
  const valueClass = variant === 'alert' && typeof value === 'number' && value > 0 ? 'text-tertiary' : 'text-on-surface'

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2 pl-1">
      <div className={`hidden size-8 shrink-0 items-center justify-center rounded-full sm:flex ${iconWrap}`}>
        <MaterialIcon name={icon} size={18} />
      </div>
      <div className="flex min-w-0 flex-col leading-none">
        <span className={`text-headline-sm ${valueClass}`}>{value}</span>
        <span className="break-words text-[11px] text-on-surface-variant sm:text-label-sm">{label}</span>
      </div>
    </div>
  )
}
