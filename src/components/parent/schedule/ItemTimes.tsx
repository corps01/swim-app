import type { DescribedItem, SessionCard, WeeklyCard } from '../../../lib/api/schedule'
import { sessionDateLabel, whenLabel, zoneLabel } from '../../../lib/scheduleText'

function Line({ card }: { card: SessionCard | WeeklyCard }) {
  const dates = 'day' in card && card.from ? card.until ? `${sessionDateLabel(card.from)} to ${sessionDateLabel(card.until)}` : `From ${sessionDateLabel(card.from)}` : ''
  return <>
    <span className="font-semibold text-on-surface">{whenLabel(card)} {zoneLabel(card.timezone, 'starts_at' in card ? card.starts_at : undefined)}</span>
    <span className="block break-words text-on-surface-variant">{[dates, card.location || 'Location to be confirmed'].filter(Boolean).join(' · ')}</span>
  </>
}

/** One requested time, with the time it would replace. */
export function ItemTimes({ item }: { item: DescribedItem }) {
  if (!item.before) return item.after ? <p className="text-sm"><Line card={item.after} /></p>
    : <p className="text-sm font-semibold">{item.date ? sessionDateLabel(item.date) : 'This time'}</p>
  return <dl className="grid gap-2 text-sm sm:grid-cols-2">
    <div><dt className="text-on-surface-variant">Now</dt><dd><Line card={item.before} /></dd></div>
    <div><dt className="text-on-surface-variant">New time</dt><dd>{item.after ? <Line card={item.after} /> : 'No longer on the schedule'}</dd></div>
  </dl>
}
