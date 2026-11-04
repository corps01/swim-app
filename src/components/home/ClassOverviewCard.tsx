import { CLASS_ACCENT_STYLES, type ClassAccentKey } from '../../lib/classAccent'
import { DriftWaves } from '../graphics/DriftWaves'
import { Badge, MaterialIcon } from '../ui'

export interface ClassOverviewSwimmer {
  id: string
  name: string
  age: number | null
  slot?: string | null
}

interface ClassOverviewCardProps {
  accent: ClassAccentKey
  title: string
  status?: 'active' | 'pending'
  /** Omit when the viewer is the instructor. */
  instructor?: string
  /** Omit on parent cards when each swimmer row carries its own time. */
  schedule?: string
  scheduleLabel?: string
  /** Small line under the schedule (e.g. why the class is missing from Today). */
  scheduleNote?: string
  location: string
  season: string | null
  wavePhase?: number
  /** The viewer's own swimmers, one row each (parent view). */
  swimmers?: ClassOverviewSwimmer[]
  /** Roster size as a single row (instructor view). */
  swimmerCount?: number
  onOpen: () => void
}

export function ClassOverviewCard({
  accent,
  title,
  status = 'active',
  instructor,
  schedule,
  scheduleLabel = 'Class schedule',
  scheduleNote,
  location,
  season,
  wavePhase = 0,
  swimmers = [],
  swimmerCount,
  onOpen,
}: ClassOverviewCardProps) {
  const style = CLASS_ACCENT_STYLES[accent]
  const seasonText = season?.replace(/^Season:\s*/, '') || 'Season dates not set'

  return (
    <article className="overflow-hidden rounded-xl border border-outline-variant/25 bg-surface-container-lowest shadow-[0_8px_24px_-8px_rgba(8,145,178,0.16)]">
      <button type="button" className="block w-full text-left" onClick={onOpen}>
        <div className="relative overflow-hidden px-3.5 py-3 text-white" style={{ background: style.gradient }}>
          <DriftWaves align="end" colors={style.waveLayers} deep phase={wavePhase} />
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/20">
                <MaterialIcon name="pool" size={18} filled />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-widest text-white/80">Class</p>
                <h3 className="truncate text-label-lg font-extrabold uppercase tracking-wide">{title}</h3>
              </div>
            </div>
            <Badge tone={status === 'pending' ? 'warning' : 'success'}>
              {status === 'pending' ? 'Pending' : 'Active'}
            </Badge>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 bg-surface-container-lowest px-3.5 py-3">
          {instructor ? (
            <Meta icon="person" tint="bg-cyan-50 text-cyan-800" label="Lead instructor" value={instructor} />
          ) : null}
          {schedule ? (
            <Meta
              icon="schedule"
              tint="bg-blue-50 text-blue-700"
              label={scheduleLabel}
              value={schedule}
              note={scheduleNote}
              wrap
            />
          ) : null}
          <Meta icon="location_on" tint="bg-emerald-50 text-cyan-700" label="Pool" value={location} />
          <Meta icon="date_range" tint="bg-purple-50 text-purple-700" label="Season" value={seasonText} />
          {swimmerCount != null ? (
            <Meta
              icon="groups"
              tint="bg-amber-50 text-amber-700"
              label="Enrolled swimmers"
              value={swimmerCount === 1 ? '1 swimmer' : `${swimmerCount} swimmers`}
            />
          ) : null}
          {swimmers.map((swimmer) => (
            <Meta
              key={swimmer.id}
              icon="face"
              tint="bg-amber-50 text-amber-700"
              label="Swimmer"
              value={swimmer.name}
              note={swimmer.slot || (swimmer.age != null ? `Age ${swimmer.age}` : undefined)}
              wrap={Boolean(swimmer.slot)}
            />
          ))}
        </div>
      </button>
    </article>
  )
}

function Meta({
  icon,
  tint,
  label,
  value,
  note,
  wrap = false,
}: {
  icon: string
  tint: string
  label: string
  value: string
  note?: string
  wrap?: boolean
}) {
  return (
    <div className="flex items-center gap-2.5">
      <div className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${tint}`}>
        <MaterialIcon name={icon} size={18} />
      </div>
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">{label}</p>
        <p className={wrap ? 'text-label-md text-on-surface' : 'truncate text-label-md text-on-surface'}>
          {value}
        </p>
        {note ? (
          <p className={wrap ? 'text-[11px] leading-snug text-on-surface-variant' : 'truncate text-[11px] text-on-surface-variant'}>
            {note}
          </p>
        ) : null}
      </div>
    </div>
  )
}
