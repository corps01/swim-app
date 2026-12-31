import type { MoneyLine, OwnerFigure, OwnerFilters } from './api/ownerMetrics'
import { INSTRUCTOR_METRICS_PATH } from './appNavigation'
import { calendarDateLabel, calendarMonthStart, shiftCalendarDate, shiftCalendarMonth } from './instructorCalendar'

export const OWNER_FIGURES: OwnerFigure[] = ['enrollment', 'workload', 'outstanding', 'revenue']
export const moneyLineLabels: Record<MoneyLine, string> = {
  session_due: 'Session plans', booking_due: 'Approved bookings not paid', credit: 'Credits recorded, not subtracted',
  session_paid: 'Session plans', booking_paid: 'Booking payments', session_recorded: 'Recorded by you, no provider confirmation',
}
export function ownerPeriods(today: string) {
  const month = (first: string) => ({ from: first, through: shiftCalendarDate(shiftCalendarMonth(first, 1), -1) }), first = calendarMonthStart(today)
  return [{ label: 'This month', ...month(first) }, { label: 'Last month', ...month(shiftCalendarMonth(first, -1)) }, { label: 'Next 30 days', from: today, through: shiftCalendarDate(today, 29) }]
}
export const periodLabel = (from: string, through: string) =>
  [from, through].map(day => calendarDateLabel(day, { month: 'short', day: 'numeric', ...(from.slice(0, 4) !== through.slice(0, 4) ? { year: 'numeric' } : {}) })).join(' – ')
export function ownerMetricsPath(filters: Partial<OwnerFilters>, figure?: OwnerFigure): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries({ from: filters.from, through: filters.through, location: filters.location, course: filters.courseId, show: figure })) if (value) query.set(key, value)
  return query.size ? `${INSTRUCTOR_METRICS_PATH}?${query}` : INSTRUCTOR_METRICS_PATH
}
