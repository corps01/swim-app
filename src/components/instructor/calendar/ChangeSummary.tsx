import type { SessionCard, WeeklyCard } from '../../../lib/api/schedule'
import { clockLabel, sessionDateLabel, weekdayLabel, zoneLabel } from '../../../lib/scheduleText'
import { cn } from '../../../lib/cn'
import { MaterialIcon } from '../../ui'

type Card = SessionCard | WeeklyCard
const day = (card: Card) => 'date' in card ? sessionDateLabel(card.date) : `Every ${weekdayLabel(card.day)}`
const time = (card: Card) => `${clockLabel(card.start)}${'date' in card ? ` to ${clockLabel(card.end)}` : ''} ${zoneLabel(card.timezone, 'date' in card ? card.starts_at : new Date())}`

function Side({ label, card, other, course }: { label?: string; card: Card; other?: Card; course: boolean }) {
  const line = (value: string, before?: string) => <span className={cn('block break-words', other && before !== value ? 'font-bold text-slate-900' : 'text-slate-600')}>{value}</span>
  return <div className="min-w-0 text-sm">
    {label && <p className="text-xs font-semibold text-slate-500">{label}</p>}
    {course && line(card.course, other?.course)}
    {line(day(card), other && day(other))}
    {line(time(card), other && time(other))}
    {line(card.location?.trim() || 'Location not set', other && (other.location?.trim() || 'Location not set'))}
  </div>
}

/** When and where, before and after. The new side is bold where it differs. */
export function ChangeSummary({ before, after }: { before?: Card; after?: Card }) {
  if (!after) return null
  if (!before) return <Side card={after} course={false} />
  return <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
    <Side label="Now" card={before} course={before.course !== after.course} />
    <MaterialIcon name="arrow_forward" size={20} className="text-slate-500" />
    <Side label="After" card={after} other={before} course={before.course !== after.course} />
  </div>
}
