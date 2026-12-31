import { useStudentWords } from '../../contexts/useStudentWords'
import { useCallback, type ReactNode } from 'react'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { AlertMessage, EmptyState, Field, MaterialIcon, Popup, SectionCard, StatusBadge } from '../../components/ui'
import { ActionButton } from '../../components/ui/ActionButton'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { controlClass } from '../../components/ui/styles'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { useCalendarQuery } from '../../hooks/useCalendarQuery'
import { fetchOwnerMetrics, fetchOwnerRows, type EnrollmentRow, type MoneyLine, type MoneyRow, type OwnerFigure, type OwnerFilters, type OwnerMetrics } from '../../lib/api/ownerMetrics'
import type { InstructorSession } from '../../lib/api/schedule'
import { sessionId } from '../../lib/api/sessionCompletion'
import {
  billingEnrollmentPath, INSTRUCTOR_HOME_PATH, INSTRUCTOR_PAYMENT_REPORTS_PATH, INSTRUCTOR_PAYMENTS_PATH, INSTRUCTOR_SWIMMERS_PATH, instructorCalendarPath, instructorSwimmerPath,
} from '../../lib/appNavigation'
import { money } from '../../lib/billing'
import { cn } from '../../lib/cn'
import { moneyLineLabels, OWNER_FIGURES, ownerMetricsPath, ownerPeriods, periodLabel } from '../../lib/ownerMetrics'
import { clockLabel, sessionDateLabel } from '../../lib/scheduleText'
import { exactRosterPath } from '../../lib/sessionRoster'
import { formatDeviceCalendarDateKey, isCalendarDateKey } from '../../lib/timeZone/calendar'

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`
const titles: Record<OwnerFigure, string> = { enrollment: 'Active enrollment', workload: 'Upcoming Sessions', outstanding: 'Outstanding', revenue: 'Confirmed revenue' }

function Filters({ filters, metrics, onChange }: { filters: OwnerFilters; metrics?: OwnerMetrics; onChange: (next: Partial<OwnerFilters>) => void }) {
  const periods = ownerPeriods(formatDeviceCalendarDateKey())
  const location = filters.location === 'none' ? 'No saved location' : metrics?.locations.find(row => row.id === filters.location)?.name
  const course = metrics?.courses.find(row => row.id === filters.courseId)?.name
  const wrongRange = filters.through < filters.from
  const date = (key: 'from' | 'through', label: string) => <Field id={`owner-${key}`} label={label} error={key === 'through' && wrongRange ? 'Enter an end date on or after the start date.' : undefined}>
    <input id={`owner-${key}`} type="date" value={filters[key]} aria-invalid={key === 'through' && wrongRange} onChange={event => { if (event.target.value) onChange({ [key]: event.target.value }) }} className={`${controlClass} min-w-0`} />
  </Field>
  return <div className="flex flex-col gap-3">
    <div role="group" aria-label="Period" className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 sm:max-w-md">{periods.map(period => {
      const active = period.from === filters.from && period.through === filters.through
      return <button key={period.label} type="button" aria-pressed={active} onClick={() => onChange({ from: period.from, through: period.through })}
        className={cn('min-h-11 rounded-lg px-1 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary', active ? 'bg-white text-action shadow-sm' : 'text-slate-600 hover:text-slate-900')}>{period.label}</button>
    })}</div>
    <div className="flex items-center justify-between gap-3">
      <p className="min-w-0 break-words text-sm text-slate-600">{[wrongRange ? 'Choose other dates' : periodLabel(filters.from, filters.through), filters.location ? location ?? 'One location' : 'All locations', filters.courseId ? course ?? 'One course' : 'All courses'].join(' · ')}</p>
      <Popup title="Filters" trigger={open => <ActionButton variant="secondary" onClick={open} leadingIcon={<MaterialIcon name="tune" size={18} />}>Filters</ActionButton>}>
        {close => <div className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">{date('from', 'From')}{date('through', 'Through')}</div>
          <Field id="owner-location" label="Location"><select id="owner-location" className={controlClass} value={filters.location ?? ''} onChange={event => onChange({ location: event.target.value })}>
            <option value="">All locations</option>{metrics?.locations.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}{metrics?.unplaced && <option value="none">No saved location</option>}</select></Field>
          <p className="text-sm text-slate-600">Upcoming Sessions use the place each one happens. Other figures use the course’s own location.</p>
          <Field id="owner-course" label="Course"><select id="owner-course" className={controlClass} value={filters.courseId ?? ''} onChange={event => onChange({ courseId: event.target.value })}>
            <option value="">All courses</option>{metrics?.courses.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></Field>
          <ActionButton onClick={close}>Done</ActionButton>
        </div>}
      </Popup>
    </div>
  </div>
}

function MoneyList({ lines }: { lines: { key: string; label: string; value: string; detail?: string; quiet?: boolean }[] }) {
  return <dl className="divide-y divide-border">{lines.map(line => <div key={line.key} className="flex items-baseline justify-between gap-4 py-3 first:pt-0 last:pb-0">
    <dt className="min-w-0 text-sm text-slate-700">{line.label}{line.detail && <span className="block text-xs text-slate-600">{line.detail}</span>}</dt>
    <dd className={cn('shrink-0 tabular-nums', line.quiet ? 'text-sm text-slate-700' : 'text-lg font-bold text-slate-900')}>{line.value}</dd>
  </div>)}</dl>
}

function Overview({ metrics, filters, open }: { metrics: OwnerMetrics; filters: OwnerFilters; open: (figure: OwnerFigure) => void }) {
  const words = useStudentWords()
  const { enrollment, workload } = metrics
  const view = (figure: OwnerFigure, label: string) => <ActionButton variant="ghost" aria-label={`${titles[figure]}: ${label}`} onClick={() => open(figure)}>{label}</ActionButton>
  return <div className="flex flex-col gap-6">
    <SectionCard title="Active enrollment" action={view('enrollment', `View ${words.many}`)} description="As of today">
      <p className="text-lg font-bold tabular-nums text-slate-900">{words.count(enrollment.students)}</p>
      <p className="text-sm text-slate-600">{plural(enrollment.places, 'course place')}{enrollment.one_time ? ` · ${enrollment.one_time} more with one-time Sessions only` : ''}</p>
    </SectionCard>
    <SectionCard title="Upcoming Sessions" action={view('workload', 'View Sessions')} description={workload.through ? `Counted through ${sessionDateLabel(workload.through)}` : undefined}>
      <dl className="grid grid-cols-3 gap-3">{([['Sessions', workload.sessions, `${workload.with_students} with ${words.many}`], ['Booked places', workload.booked, null],
        ['Open places', workload.open, [workload.held ? `${workload.held} held for waitlist` : '', workload.unlimited ? `${plural(workload.unlimited, 'Session')} without a limit` : ''].filter(Boolean).join(' · ') || null]] as const).map(([label, value, hint]) =>
        <div key={label} className="min-w-0"><dt className="text-sm text-slate-600">{label}</dt><dd className="text-lg font-bold tabular-nums text-slate-900">{value}</dd>{hint && <dd className="text-xs text-slate-600">{hint}</dd>}</div>)}</dl>
    </SectionCard>
    <SectionCard title="Outstanding" action={view('outstanding', 'View records')}>
      <p className="mb-3 text-sm text-slate-600">Due through {sessionDateLabel(filters.through)}, with anything overdue</p>
      {metrics.outstanding.length ? <MoneyList lines={metrics.outstanding.map(row => ({ key: row.line + row.currency, label: `${moneyLineLabels[row.line]} · ${row.currency}`, value: money(row.amount, row.currency), quiet: row.line === 'credit',
        detail: row.line === 'booking_due' ? plural(row.count, 'booking') : [row.overdue ? `${money(row.overdue, row.currency)} overdue` : '', row.recorded ? `includes ${money(row.recorded, row.currency)} you recorded as paid` : ''].filter(Boolean).join(' · ') || undefined }))} />
        : <p className="text-sm text-slate-600">Nothing due.</p>}
    </SectionCard>
    <SectionCard title="Confirmed revenue" action={view('revenue', 'View payments')}>
      <p className="mb-3 text-sm text-slate-600">After refunds. Pending and failed payments are left out.</p>
      {metrics.revenue.length ? <MoneyList lines={metrics.revenue.map(row => ({ key: row.line + row.currency, label: `${moneyLineLabels[row.line]} · ${row.currency}`, value: money(row.net, row.currency), quiet: row.line === 'session_recorded',
        detail: row.line === 'session_recorded' ? 'Not part of confirmed revenue' : [`${money(row.collected, row.currency)} collected`, row.refunded ? `${money(row.refunded, row.currency)} refunded` : '',
          row.line === 'booking_paid' ? row.fees == null ? 'provider fees not reported yet' : `${money(row.fees, row.currency)} provider fees` : ''].filter(Boolean).join(' · ') }))} />
        : <p className="text-sm text-slate-600">No confirmed payments in this period.</p>}
    </SectionCard>
  </div>
}

function RowButton({ onClick, title, lines, value, badge }: { onClick: () => void; title: string; lines: (string | null)[]; value?: string; badge?: ReactNode }) {
  return <li><button type="button" onClick={onClick} className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-1 text-left hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
    <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2 break-words font-semibold text-slate-900">{title}{badge}</span>
      {lines.filter(Boolean).map(line => <span key={line} className="block break-words text-sm text-slate-600">{line}</span>)}</span>
    {value && <span className="shrink-0 font-semibold tabular-nums text-slate-900">{value}</span>}
    <MaterialIcon name="chevron_right" size={20} className="shrink-0 text-slate-500" />
  </button></li>
}

function moneyRow(row: MoneyRow, figure: OwnerFigure, navigate: (path: string) => void) {
  const net = figure === 'revenue' ? row.amount - row.refunded : row.amount
  const path = row.line === 'booking_paid' ? `${INSTRUCTOR_PAYMENTS_PATH}?receipt=${row.id}` : row.line === 'booking_due' ? instructorSwimmerPath(row.child_id)
    : billingEnrollmentPath(row.enrollment_id!, true, row.plan_id ? 'documents' : 'pricing', row.plan_id ? { plan: row.plan_id } : undefined)
  const when = row.line === 'session_due' ? 'Due' : row.line === 'booking_due' ? 'Approved' : row.line === 'credit' || row.line === 'session_recorded' ? 'Recorded' : 'Paid'
  return <RowButton key={row.line + row.id} onClick={() => navigate(path)} title={row.student} value={money(net, row.currency)} lines={[
    row.course, [row.label, `${when} ${sessionDateLabel(row.day)}`, row.recorded && row.line === 'session_due' ? 'recorded by you' : ''].filter(Boolean).join(' · '),
    row.refunded ? `${money(row.amount, row.currency)} collected, ${money(row.refunded, row.currency)} refunded` : null]} />
}

function Records({ figure, filters }: { figure: OwnerFigure; filters: OwnerFilters }) {
  const words = useStudentWords()
  const { navigate, search } = useAppPath()
  const { from, through, location, courseId } = filters
  const load = useCallback(() => fetchOwnerRows(figure, { from, through, location, courseId }), [figure, from, through, location, courseId])
  const { data, error, invalidate } = useCalendarQuery(`${figure}:${from}:${through}:${location ?? ''}:${courseId ?? ''}`, load)
  if (error) return <Failed message={error} retry={() => invalidate(() => true)} />
  if (!data) return <SkeletonRows label={`Loading ${titles[figure].toLowerCase()}`} count={5} />
  const here = `${window.location.pathname}${search}`
  const broader = { enrollment: [`All ${words.many}`, INSTRUCTOR_SWIMMERS_PATH], workload: ['Calendar', instructorCalendarPath({ date: data.rows.length ? (data.rows[0] as InstructorSession).date : from, view: 'month', courseId })],
    outstanding: ['Payment reports', `${INSTRUCTOR_PAYMENT_REPORTS_PATH}?through=${through}`], revenue: ['Payments', INSTRUCTOR_PAYMENTS_PATH] }[figure]
  const lines = figure === 'outstanding' || figure === 'revenue' ? (Object.keys(moneyLineLabels) as MoneyLine[]).filter(line => (data.rows as MoneyRow[]).some(row => row.line === line)) : []
  return <div className="flex flex-col gap-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-slate-600">{data.total > data.rows.length ? `First ${data.rows.length} of ${data.total}` : plural(data.total, 'record')}</p>
      <ActionButton variant="ghost" onClick={() => navigate(broader[1])}>{broader[0]}</ActionButton>
    </div>
    {!data.rows.length ? <EmptyState title="Nothing here for these filters" description="Try other dates, a different location or another course." />
      : figure === 'enrollment' ? <ul className="flat-list">{(data.rows as EnrollmentRow[]).map(row => <RowButton key={row.id} title={row.student} lines={[row.course]}
        badge={row.one_time && <StatusBadge tone="neutral">One-time</StatusBadge>} onClick={() => navigate(instructorSwimmerPath(row.child_id, { from: here }))} />)}</ul>
        : figure === 'workload' ? <ul className="flat-list">{(data.rows as InstructorSession[]).map(row => <RowButton key={sessionId(row)} title={`${sessionDateLabel(row.date)} · ${clockLabel(row.start)}`}
          badge={row.moved && <StatusBadge tone="attention">Moved</StatusBadge>} lines={[row.course, row.place || 'Location not set', `${row.students.length} booked${row.open == null ? '' : ` · ${row.open} open`}${row.held ? ` · ${row.held} held for waitlist` : ''}`]}
          onClick={() => navigate(exactRosterPath(row, here))} />)}</ul>
          : lines.map(line => <SectionCard key={line} title={moneyLineLabels[line]}><ul className="flat-list">{(data.rows as MoneyRow[]).filter(row => row.line === line).map(row => moneyRow(row, figure, navigate))}</ul></SectionCard>)}
  </div>
}

const Failed = ({ message, retry }: { message: string; retry: () => void }) =>
  <div className="flex flex-col items-start gap-2"><AlertMessage>{message}</AlertMessage><ActionButton variant="secondary" onClick={retry}>Try again</ActionButton></div>

export default function InstructorMetricsPage() {
  const { search, navigate, replace, goBack } = useAppPath()
  const { user } = useAuth()
  const query = new URLSearchParams(search), [month] = ownerPeriods(formatDeviceCalendarDateKey())
  const day = (key: 'from' | 'through') => { const value = query.get(key); return isCalendarDateKey(value) ? value : month[key] }
  const from = day('from'), through = day('through'), location = query.get('location') || undefined, courseId = query.get('course') || undefined
  const filters = { from, through, location, courseId }, figure = OWNER_FIGURES.find(item => item === query.get('show')), valid = through >= from
  const load = useCallback(() => fetchOwnerMetrics({ from, through, location, courseId }), [from, through, location, courseId])
  const { data, lastData, error, invalidate } = useCalendarQuery(valid ? `${from}:${through}:${location ?? ''}:${courseId ?? ''}` : '', load)

  return <InstructorShell activeTab="agenda" onNavigate={navigate} instructorName={user?.fullName ?? 'Instructor'} screenTitle={figure ? titles[figure] : 'Business'}
    onBack={() => goBack(figure ? ownerMetricsPath(filters) : INSTRUCTOR_HOME_PATH)}>
    <div className="flex flex-col gap-6 px-margin-screen pb-10 pt-5">
      <Filters filters={filters} metrics={data ?? lastData} onChange={next => replace(ownerMetricsPath({ ...filters, ...next }, figure))} />
      {!valid ? <AlertMessage>Enter an end date on or after the start date.</AlertMessage>
        : figure ? <Records figure={figure} filters={filters} />
          : error ? <Failed message={error} retry={() => invalidate(() => true)} />
            : data ? <Overview metrics={data} filters={filters} open={next => navigate(ownerMetricsPath(filters, next))} /> : <SkeletonRows label="Loading business figures" count={5} />}
    </div>
  </InstructorShell>
}
