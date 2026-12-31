import { useStudentWords } from '../../contexts/useStudentWords'
import { useCallback } from 'react'
import { useAppPath } from '../../hooks/useAppPath'
import { useCalendarQuery } from '../../hooks/useCalendarQuery'
import { fetchOwnerMetrics, type MoneyLine } from '../../lib/api/ownerMetrics'
import { INSTRUCTOR_METRICS_PATH } from '../../lib/appNavigation'
import { money } from '../../lib/billing'
import { moneyLineLabels, ownerMetricsPath, ownerPeriods } from '../../lib/ownerMetrics'
import { formatDeviceCalendarDateKey } from '../../lib/timeZone/calendar'
import { AlertMessage, SectionCard } from '../ui'
import { ActionButton } from '../ui/ActionButton'
import { SkeletonRows } from '../ui/LoadingSkeleton'

/** This month’s business figures in short, with a link to each one. */
export function BusinessGlance({ className }: { className?: string }) {
  const words = useStudentWords()
  const { navigate } = useAppPath()
  const [{ from, through }] = ownerPeriods(formatDeviceCalendarDateKey())
  const load = useCallback(() => fetchOwnerMetrics({ from, through }), [from, through])
  const { data, error, invalidate } = useCalendarQuery(from, load)
  const byLine = (rows: { line: MoneyLine; text: string }[]) => [...new Set(rows.map(row => row.line))]
    .map(line => `${moneyLineLabels[line]} ${rows.filter(row => row.line === line).map(row => row.text).join(', ')}`).join(' · ')
  const items = data && ([
    ['enrollment', 'Active enrollment', words.count(data.enrollment.students)],
    ['workload', 'Upcoming Sessions', `${data.workload.sessions} · ${data.workload.booked} booked, ${data.workload.open} open`],
    ['outstanding', 'Outstanding', byLine(data.outstanding.filter(row => row.line !== 'credit').map(row => ({ line: row.line, text: money(row.amount, row.currency) + (row.recorded ? ` (includes ${money(row.recorded, row.currency)} you recorded as paid)` : '') }))) || 'Nothing due'],
    ['revenue', 'Confirmed revenue', byLine(data.revenue.filter(row => row.line !== 'session_recorded').map(row => ({ line: row.line, text: money(row.net, row.currency) }))) || 'None yet'],
  ] as const)
  return <SectionCard title="Business this month" className={className}
    action={<ActionButton variant="ghost" onClick={() => navigate(INSTRUCTOR_METRICS_PATH)}>View all</ActionButton>}>
    {error ? <div className="flex flex-col items-start gap-2"><AlertMessage>{error}</AlertMessage><ActionButton variant="secondary" onClick={() => invalidate(() => true)}>Try again</ActionButton></div>
      : !items ? <SkeletonRows label="Loading business figures" count={2} />
        : <ul className="grid sm:grid-cols-2 sm:gap-x-8">{items.map(([figure, label, value]) => <li key={figure} className="border-t border-border">
          <button type="button" onClick={() => navigate(ownerMetricsPath({ from, through }, figure))}
            className="flex min-h-11 w-full flex-col gap-0.5 py-3 text-left hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            <span className="text-sm text-slate-600">{label}</span><span className="break-words font-semibold tabular-nums text-slate-900">{value}</span>
          </button></li>)}</ul>}
  </SectionCard>
}
