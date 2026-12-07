import type { AgendaSession, AgendaSwimmerSummary } from '../../lib/api/agenda'
import type { SessionTimingBadge } from '../../lib/agendaSessionTiming'
import { formatTime12h, formatTimeRange12h } from '../../lib/courseSchedule'
import { MaterialIcon, ProfileAvatar } from '../ui'
import { cn } from '../../lib/cn'
import { accentForCourse } from '../../lib/courseAccent'
import { wavePhaseFor } from '../graphics/DriftWaves'
import { CompactCourseHeader } from '../home/CompactCourseHeader'
import { useBranding } from '../../contexts/BrandingContext'

function locationBadge(session: AgendaSession): string {
  const base = session.location?.trim() || 'Location TBD'
  const detail = session.locationDetail?.trim()
  return detail ? `${base} — ${detail}` : base
}

function TimingPill({ badge }: { badge: SessionTimingBadge }) {
  const label = badge === 'next_up' ? 'Next up'
    : badge === 'in_session' ? 'In session'
    : badge === 'morning' ? 'Morning'
    : badge === 'evening' ? 'Evening' : 'Later'
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white">
      <MaterialIcon name={badge === 'in_session' ? 'play_circle' : 'schedule'} size={14} />
      {label}
    </span>
  )
}

function SwimmerDeckChip({
  swimmer,
  slotLabel,
}: {
  swimmer: AgendaSwimmerSummary
  slotLabel: string | null
}) {
  const label = `${swimmer.firstName} ${swimmer.lastName.charAt(0)}${swimmer.lastName ? '.' : ''}`
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-slate-50 px-2 py-1">
      <ProfileAvatar firstName={swimmer.firstName} lastName={swimmer.lastName} size="xs" />
      <span className="min-w-0 truncate text-xs font-semibold text-slate-900">{label}</span>
      {slotLabel ? <span className="text-xs text-slate-500">· {slotLabel}</span> : null}
      {swimmer.hasMedicalFlag ? (
        <span title="Medical note on file" aria-label="Medical note on file" className="inline-flex text-amber-700">
          <MaterialIcon name="health_and_safety" size={16} />
        </span>
      ) : null}

    </span>
  )
}

interface AgendaSessionCardProps {
  session: AgendaSession
  timingBadge: SessionTimingBadge
  emphasize?: boolean
  onOpenDeck: () => void
}

export function AgendaSessionCard({
  session,
  timingBadge,
  emphasize = false,
  onOpenDeck,
}: AgendaSessionCardProps) {
  const { branding } = useBranding()
  const accent = accentForCourse(session.courseId)
  const enrolled = session.swimmers.length
  const pendingForms = session.swimmers.filter((swimmer) => swimmer.hasFormAlert).length
  const previewSwimmers = session.swimmers.slice(0, 2)
  const remainingSwimmers = enrolled - previewSwimmers.length

  return (
    <article
      className={cn(
        'interactive-card overflow-hidden rounded-xl border bg-white text-left shadow-sm transition-colors hover:shadow-md',
        emphasize ? 'border-teal-200 hover:border-teal-300' : 'border-slate-100 hover:border-teal-200',
      )}
    >
      <button
        type="button"
        className="group block w-full text-left transition-colors hover:bg-slate-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-700"
        aria-label={`Open session roster for ${session.courseName} to mark attendance and review BUDS check-ins`}
        onClick={onOpenDeck}
      >
        <CompactCourseHeader
          accent={accent}
          title={session.courseName}
          wavePhase={wavePhaseFor(session.courseId)}
          aside={<TimingPill badge={timingBadge} />}
        />

        <div className="flex flex-col gap-2.5 p-4">
          <div>
            <p className="text-lg font-semibold tracking-tight text-slate-900">
              {session.endTime
                ? formatTimeRange12h(session.startTime, session.endTime)
                : formatTime12h(session.startTime)}
            </p>
            <p className="mt-1 flex items-start gap-1 text-sm text-slate-600">
              <MaterialIcon name="location_on" size={16} />
              <span className="min-w-0 break-words">{locationBadge(session)}</span>
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">
              {enrolled === 1 ? `1 ${branding.studentTermSingular}` : `${enrolled} ${branding.studentTermPlural}`}
              {session.formsAssigned && enrolled > 0 ? (
                <span className={pendingForms > 0 ? 'font-medium text-amber-900' : ''}>
                  {pendingForms > 0 ? ` · ${pendingForms} with forms pending` : ' · Forms complete'}
                </span>
              ) : null}
            </p>
            {enrolled > 0 ? (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {previewSwimmers.map((swimmer) => (
                  <SwimmerDeckChip
                    key={swimmer.childId}
                    swimmer={swimmer}
                    slotLabel={swimmer.slotStartTime ? formatTime12h(swimmer.slotStartTime) : null}
                  />
                ))}
                {remainingSwimmers > 0 ? (
                  <span className="inline-flex h-8 items-center rounded-full bg-slate-100 px-2 text-xs font-medium text-slate-600">
                    +{remainingSwimmers} more
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-2.5 transition-colors group-hover:bg-teal-50/50">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-teal-800">Open roster</p>
            <p className="text-xs text-slate-500">Attendance · BUDS review</p>
          </div>
          <MaterialIcon name="arrow_forward" size={18} className="text-teal-800" />
        </div>
      </button>
    </article>
  )
}
