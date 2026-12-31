import { MaterialIcon } from '../ui'
import type { OpenRequest } from './openRequests'

const looks: Record<OpenRequest['kind'], [string, string]> = {
  offer: ['event_available', 'bg-amber-50 text-amber-900'],
  payment: ['payments', 'bg-amber-50 text-amber-900'],
  waiting: ['hourglass_top', 'bg-aqua-mist text-sky-800'],
}

/** Requests a family is waiting on, so a booked time never looks lost before approval. */
export function OpenBookingCards({ rows, childId, onNavigate }: {
  /** From useOpenRequests. */
  rows: OpenRequest[] | undefined
  childId?: string | null
  onNavigate: (path: string) => void
}) {
  const visible = rows?.filter(row => !childId || row.children.includes(childId)) ?? []
  if (!visible.length) return null
  return (
    <section aria-label="Booking requests" className="grid gap-2">
      <ul className="stagger flat-list">
        {visible.map(row => {
          const [icon, tone] = looks[row.kind]
          return (
            <li key={row.id}>
              <button type="button" onClick={() => onNavigate(row.path)}
                className="interactive-card flex w-full rounded-lg items-center gap-3 text-left">
                <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${tone}`}>
                  <MaterialIcon name={icon} size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-bold text-on-surface">{row.title}</span>
                  <span className="block break-words text-sm text-on-surface-variant">{row.detail}</span>
                </span>
                <MaterialIcon name="chevron_right" size={20} className="shrink-0 text-outline" />
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
