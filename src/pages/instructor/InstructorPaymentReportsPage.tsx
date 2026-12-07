import { useMemo, useState } from 'react'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { Badge, Button, Card, MaterialIcon, ProfileAvatar, StatusBadge } from '../../components/ui'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { INSTRUCTOR_PAYMENT_REPORTS_PATH, INSTRUCTOR_PAYMENTS_PATH } from '../../lib/appNavigation'

type PaymentStatus = 'Provider confirmed' | 'Awaiting provider' | 'Provider declined' | 'Refunded by provider'
type PaymentType = 'Hosted checkout' | 'Provider refund'

type PaymentRow = {
  id: string
  studentId: string
  studentName: string
  date: string
  time: string
  family: string
  swimmer: string
  course: string
  type: PaymentType
  provider: string
  transactionId: string
  amount: number
  status: PaymentStatus
}

const paymentRows: PaymentRow[] = [
  { id: '1', studentId: 'demo-ava', studentName: 'Ava Martínez', date: '2026-12-02', time: '9:42 AM', family: 'Martínez', swimmer: 'Ava', course: 'Foundations · 6 weeks', type: 'Hosted checkout', provider: 'PayPal', transactionId: 'PP-8K3D2A91', amount: 375, status: 'Provider confirmed' },
  { id: '2', studentId: 'demo-noah', studentName: 'Noah Johnson', date: '2026-12-01', time: '4:18 PM', family: 'Johnson', swimmer: 'Noah', course: 'Review series · December', type: 'Hosted checkout', provider: 'Square', transactionId: 'sq_3N7A20F1', amount: 300, status: 'Provider confirmed' },
  { id: '3', studentId: 'demo-mia', studentName: 'Mia Thompson', date: '2026-11-30', time: '8:00 AM', family: 'Thompson', swimmer: 'Mia', course: 'Foundations · 6 weeks', type: 'Hosted checkout', provider: 'Square', transactionId: 'sq_4DF71C', amount: 375, status: 'Awaiting provider' },
  { id: '4', studentId: 'demo-mateo', studentName: 'Mateo Martínez', date: '2026-11-29', time: '11:05 AM', family: 'Martínez', swimmer: 'Mateo', course: 'Weekly practice · Mondays', type: 'Provider refund', provider: 'PayPal', transactionId: 'PP-19X4B721', amount: 300, status: 'Refunded by provider' },
  { id: '5', studentId: 'demo-sofia', studentName: 'Sofia Rivera', date: '2026-11-27', time: '2:32 PM', family: 'Rivera', swimmer: 'Sofia', course: 'Review series · December', type: 'Hosted checkout', provider: 'PayPal', transactionId: 'PP-3M2J8C6', amount: 450, status: 'Provider confirmed' },
  { id: '6', studentId: 'demo-eli', studentName: 'Eli Lee', date: '2026-11-26', time: '10:14 AM', family: 'Lee', swimmer: 'Eli', course: 'Weekly practice · Mondays', type: 'Hosted checkout', provider: 'Square', transactionId: 'sq_92A0E8', amount: 225, status: 'Provider confirmed' },
]

const feeRows = [
  { provider: 'PayPal', studentName: 'Ava Martínez', description: 'Processing fee · Ava Martínez', amount: 10.88 },
  { provider: 'Square', studentName: 'Noah Johnson', description: 'Processing fee · Noah Johnson', amount: 8.99 },
  { provider: 'Square', studentName: 'Eli Lee', description: 'Processing fee · Eli Lee', amount: 1.78 },
]

const refundRows = [
  { date: '2026-11-29', studentName: 'Mateo Martínez', family: 'Martínez, Mateo', reason: 'Deposit returned', amount: 300 },
]

function money(value: number) {
  return value.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
}

function statusTone(status: PaymentStatus) {
  if (status === 'Provider confirmed') return 'positive' as const
  if (status === 'Awaiting provider') return 'attention' as const
  return 'danger' as const
}

export function InstructorPaymentReportsPage() {
  const { user } = useAuth()
  const { navigate, goBack, search: locationSearch } = useAppPath()
  const focusParams = new URLSearchParams(locationSearch)
  const focusedStudentId = focusParams.get('student')?.trim() || null
  const focusedStudentName = focusParams.get('studentName')?.trim() || null
  const focusedCourseName = focusParams.get('courseName')?.trim() || null
  const isFocusedStudentView = Boolean(focusedStudentName || focusedStudentId)
  const displayStudentName = focusedStudentName ?? 'Selected student'
  const reportScopeKey = `${focusedStudentId ?? ''}:${focusedStudentName ?? ''}:${focusedCourseName ?? ''}`
  const [fromDate, setFromDate] = useState('2026-11-01')
  const [toDate, setToDate] = useState('2026-12-03')
  const [provider, setProvider] = useState('All providers')
  const [courseSelection, setCourseSelection] = useState({ scopeKey: reportScopeKey, value: focusedCourseName ?? 'All courses' })
  const [paymentType, setPaymentType] = useState('All types')
  const [status, setStatus] = useState('All statuses')
  const [selectedRow, setSelectedRow] = useState<PaymentRow | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const course = courseSelection.scopeKey === reportScopeKey ? courseSelection.value : (focusedCourseName ?? 'All courses')
  const courseOptions = Array.from(new Set([
    ...(focusedCourseName ? [focusedCourseName] : []),
    'Foundations · 6 weeks',
    'Review series · December',
    'Weekly practice · Mondays',
  ]))

  const filteredRows = useMemo(() => paymentRows.filter((row) => (
    ((!focusedStudentName && !focusedStudentId) || (focusedStudentName ? row.studentName.toLowerCase() === focusedStudentName.toLowerCase() : row.studentId === focusedStudentId))
      && (provider === 'All providers' || row.provider === provider)
      && (course === 'All courses' || row.course === course)
      && (paymentType === 'All types' || row.type === paymentType)
      && (status === 'All statuses' || row.status === status)
      && row.date >= fromDate
      && row.date <= toDate
  )), [course, focusedStudentId, focusedStudentName, fromDate, paymentType, provider, status, toDate])

  const confirmedTotal = filteredRows.filter((row) => row.status === 'Provider confirmed').reduce((total, row) => total + row.amount, 0)
  const visibleFeeRows = focusedStudentName ? feeRows.filter((row) => row.studentName.toLowerCase() === focusedStudentName.toLowerCase()) : feeRows
  const visibleRefundRows = focusedStudentName ? refundRows.filter((row) => row.studentName.toLowerCase() === focusedStudentName.toLowerCase()) : refundRows
  const feeTotal = visibleFeeRows.reduce((total, row) => total + row.amount, 0)
  const refundTotal = filteredRows.filter((row) => row.status === 'Refunded by provider').reduce((total, row) => total + row.amount, 0)
  const visibleRefundTotal = visibleRefundRows.reduce((total, row) => total + row.amount, 0)
  const awaitingCount = filteredRows.filter((row) => row.status === 'Awaiting provider').length

  function showMessage(value: string) {
    setMessage(value)
    window.setTimeout(() => setMessage(null), 3000)
  }

  return (
    <InstructorShell
      activeTab="payments"
      onNavigate={navigate}
      instructorName={user?.fullName ?? 'Instructor'}
      wideContent
      screenTitle="Payment reports"
      onBack={() => goBack(INSTRUCTOR_PAYMENTS_PATH)}
    >
      <div className="flex flex-col gap-5 px-margin-screen pb-10 pt-5">
        {isFocusedStudentView ? (
          <Card variant="outline" className="border-teal-100">
            <div className="flex flex-col gap-5">
              <div className="flex items-start gap-3">
                <ProfileAvatar name={displayStudentName} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">Student payment view</p>
                    <StatusBadge tone="neutral">Sandbox data</StatusBadge>
                  </div>
                  <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">Payments for {displayStudentName}</h2>
                  <p className="mt-1 text-sm text-slate-600">{focusedCourseName ?? 'All linked Courses'} · External provider activity for this student</p>
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 px-4 py-3">
                <p className="text-sm font-semibold text-slate-800">What this view means</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">These records describe activity reported by an external provider. SplashPass has not processed, verified, or moved the payment.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="secondary" onClick={() => navigate(INSTRUCTOR_PAYMENT_REPORTS_PATH)}>Show all students</Button>
                <Button size="sm" variant="ghost" leadingIcon={<MaterialIcon name="print" size={17} />} onClick={() => showMessage('Print preview opened in demo mode.')}>Print student report</Button>
                <Button size="sm" variant="ghost" leadingIcon={<MaterialIcon name="download" size={17} />} onClick={() => showMessage('CSV export prepared in demo mode.')}>Export student CSV</Button>
              </div>
            </div>
          </Card>
        ) : (
          <section className="flex flex-col gap-4 rounded-2xl bg-gradient-to-br from-teal-800 to-cyan-700 p-6 text-white sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <Badge tone="primary" className="bg-white/15 text-white">Sandbox preview</Badge>
              <h2 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">Provider activity, ready for review.</h2>
              <p className="mt-2 text-sm leading-relaxed text-teal-50">Review hosted checkout attempts, provider references, webhook status, fees, refunds, and the family or student connected to each record.</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" className="bg-white text-teal-900 shadow-none hover:bg-teal-50" leadingIcon={<MaterialIcon name="print" size={17} />} onClick={() => showMessage('Print preview opened in demo mode.')}>Print report</Button>
              <Button size="sm" variant="secondary" leadingIcon={<MaterialIcon name="download" size={17} />} onClick={() => showMessage('CSV export prepared in demo mode.')}>Export CSV</Button>
            </div>
          </section>
        )}

        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{isFocusedStudentView ? 'At a glance' : 'Report totals'}</h2>
              <p className="mt-1 text-sm text-slate-600">{isFocusedStudentView ? `A quick read of ${displayStudentName}'s provider activity.` : 'A quick read of provider activity in the selected range.'}</p>
            </div>
            <StatusBadge tone="neutral">{isFocusedStudentView ? 'Selected student' : 'All students'}</StatusBadge>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ['Provider confirmed', money(confirmedTotal), 'payments', 'text-emerald-700'],
              ['Provider fees · preview', money(feeTotal), 'receipt_long', 'text-slate-700'],
              ['Refunds · preview', money(isFocusedStudentView ? visibleRefundTotal : refundTotal), 'undo', 'text-amber-700'],
              ['Awaiting confirmation', `${awaitingCount}`, 'schedule', 'text-teal-700'],
            ].map(([label, value, icon, color]) => <Card key={label} variant="outline" className="gap-2 p-4"><MaterialIcon name={icon} size={22} className={color} /><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p><p className="text-2xl font-extrabold tracking-tight text-slate-900">{value}</p></Card>)}
          </div>
        </div>

        <Card variant="outline">
          <div className="flex items-start gap-3">
            <MaterialIcon name="filter_alt" size={22} className="mt-0.5 text-teal-700" />
            <div><h2 className="text-lg font-bold text-slate-900">{isFocusedStudentView ? 'Refine this student view' : 'Report filters'}</h2><p className="mt-1 text-sm text-slate-600">{isFocusedStudentView ? 'Adjust the date range or provider details without leaving this student.' : 'Narrow the report before printing or sharing it.'}</p></div>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm font-semibold text-slate-700">From<input aria-label="From date" type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-900" /></label>
            <label className="text-sm font-semibold text-slate-700">To<input aria-label="To date" type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-900" /></label>
            <label className="text-sm font-semibold text-slate-700">Provider<select aria-label="Provider" value={provider} onChange={(event) => setProvider(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-900"><option>All providers</option><option>PayPal</option><option>Square</option></select></label>
            <label className="text-sm font-semibold text-slate-700">Course<select aria-label="Course" value={course} onChange={(event) => setCourseSelection({ scopeKey: reportScopeKey, value: event.target.value })} className="mt-1 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-900"><option>All courses</option>{courseOptions.map((value) => <option key={value}>{value}</option>)}</select></label>
            <label className="text-sm font-semibold text-slate-700">Payment type<select aria-label="Payment type" value={paymentType} onChange={(event) => setPaymentType(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-900"><option>All types</option><option>Hosted checkout</option><option>Provider refund</option></select></label>
            <label className="text-sm font-semibold text-slate-700">Status<select aria-label="Status" value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-900"><option>All statuses</option><option>Provider confirmed</option><option>Awaiting provider</option><option>Provider declined</option><option>Refunded by provider</option></select></label>
          </div>
          <p className="mt-4 text-xs text-slate-500">Showing {filteredRows.length} of {paymentRows.length} demo transactions · {fromDate} to {toDate}{isFocusedStudentView ? ` · ${displayStudentName}` : ''}</p>
        </Card>

        <Card variant="outline" className="overflow-hidden p-0">
          <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between"><div><h2 className="flex items-center gap-2 text-lg font-bold text-slate-900"><MaterialIcon name="table_view" size={20} className="text-teal-700" />{focusedStudentName ? `Payment events for ${focusedStudentName}` : 'Payment events'}</h2><p className="mt-1 text-sm text-slate-600">Select a row to separate the provider reference from the SplashPass record context.</p></div><StatusBadge tone="neutral">Sandbox data</StatusBadge></div>
          <div className="overflow-x-auto"><table className="min-w-[980px] w-full text-left"><thead className="border-y border-slate-100 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Date</th><th className="px-5 py-3">Family / student</th><th className="px-5 py-3">Course</th><th className="px-5 py-3">Type</th><th className="px-5 py-3">Provider / transaction</th><th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Amount</th></tr></thead><tbody className="divide-y divide-slate-100">{filteredRows.map((row) => <tr key={row.id} className="hover:bg-slate-50"><td className="px-5 py-3 text-sm text-slate-700">{row.date}<span className="block text-xs text-slate-500">{row.time}</span></td><td className="px-5 py-3"><button type="button" onClick={() => setSelectedRow(row)} className="text-left font-semibold text-teal-800 hover:text-teal-900"><span className="block">{row.family}</span><span className="text-xs font-normal text-slate-500">{row.swimmer}</span></button></td><td className="px-5 py-3 text-sm text-slate-700">{row.course}</td><td className="px-5 py-3 text-sm text-slate-700">{row.type}</td><td className="px-5 py-3"><span className="block text-sm font-semibold text-slate-800">{row.provider}</span><span className="text-xs text-slate-500">{row.transactionId}</span></td><td className="px-5 py-3"><StatusBadge tone={statusTone(row.status)}>{row.status}</StatusBadge></td><td className="px-5 py-3 text-right font-bold text-slate-900">{money(row.amount)}</td></tr>)}</tbody></table></div>
          {filteredRows.length === 0 ? <div className="flex flex-col items-center gap-3 p-8 text-center"><p className="text-sm text-slate-600">{isFocusedStudentView ? `No provider events recorded for ${displayStudentName} yet.` : 'No transactions match these filters. Adjust the date range or provider.'}</p>{isFocusedStudentView ? <Button size="sm" variant="secondary" onClick={() => navigate(INSTRUCTOR_PAYMENTS_PATH)}>Back to student payment views</Button> : null}</div> : null}
          {selectedRow ? <div className="m-5 rounded-xl border border-teal-100 bg-teal-50 p-4"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-teal-700">Selected provider event</p><h3 className="mt-1 font-bold text-slate-900">{selectedRow.family}, {selectedRow.swimmer} · {money(selectedRow.amount)}</h3><p className="mt-1 text-sm text-slate-600">{selectedRow.type} for {selectedRow.course} via {selectedRow.provider}.</p></div><button type="button" onClick={() => setSelectedRow(null)} className="text-sm font-semibold text-teal-800">Clear</button></div><div className="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-2"><p>Provider reference: <span className="font-semibold text-slate-900">{selectedRow.transactionId}</span></p><p>Provider status: <span className="font-semibold text-slate-900">{selectedRow.status}</span></p><p>Event received: <span className="font-semibold text-slate-900">{selectedRow.date} at {selectedRow.time}</span></p><p>SplashPass record: <span className="font-semibold text-slate-900">Preview only</span></p></div></div> : null}
        </Card>

        <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card variant="outline" className="overflow-hidden p-0"><div className="flex items-start justify-between gap-3 p-5"><div><h2 className="flex items-center gap-2 text-lg font-bold text-slate-900"><MaterialIcon name="receipt_long" size={20} className="text-teal-700" />Provider fees</h2><p className="mt-1 text-sm text-slate-600">Preview the fee data a live provider report can supply.</p></div><Button size="sm" variant="secondary" onClick={() => showMessage('Fee report printed in demo mode.')}>Print</Button></div><div className="divide-y divide-slate-100 border-t border-slate-100">{visibleFeeRows.length > 0 ? visibleFeeRows.map((row) => <div key={row.description} className="flex items-center gap-3 px-5 py-3"><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-900">{row.provider}</p><p className="text-xs text-slate-500">{row.description}</p></div><p className="font-semibold text-slate-800">{money(row.amount)}</p></div>) : <p className="px-5 py-6 text-sm text-slate-600">No provider fees recorded for this student yet.</p>}<div className="flex justify-between bg-slate-50 px-5 py-3 text-sm font-bold text-slate-900"><span>Total fees</span><span>{money(feeTotal)}</span></div></div></Card>
          <Card variant="outline" className="overflow-hidden p-0"><div className="flex items-start justify-between gap-3 p-5"><div><h2 className="flex items-center gap-2 text-lg font-bold text-slate-900"><MaterialIcon name="undo" size={20} className="text-amber-700" />Provider refunds</h2><p className="mt-1 text-sm text-slate-600">Keep provider-side refunds visible without implying SplashPass initiated them.</p></div><Button size="sm" variant="secondary" onClick={() => showMessage('Refund report exported in demo mode.')}>Export</Button></div><div className="divide-y divide-slate-100 border-t border-slate-100">{visibleRefundRows.length > 0 ? visibleRefundRows.map((row) => <div key={row.date} className="flex items-center gap-3 px-5 py-3"><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-900">{row.family}</p><p className="text-xs text-slate-500">{row.date} · {row.reason}</p></div><p className="font-semibold text-amber-800">-{money(row.amount)}</p></div>) : <p className="px-5 py-6 text-sm text-slate-600">No provider refunds recorded for this student yet.</p>}<div className="flex justify-between bg-slate-50 px-5 py-3 text-sm font-bold text-slate-900"><span>Total refunds</span><span>{money(focusedStudentName ? visibleRefundTotal : refundTotal)}</span></div></div></Card>
        </section>

        <p className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600"><MaterialIcon name="info" size={17} className="mt-0.5 shrink-0 text-teal-700" />Sandbox values mirror the reference report structure. Live provider confirmations, signed webhook events, refunds, disputes, and receipt attachments will replace these fixtures after the provider integration is approved.</p>
        {message ? <p role="status" className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800"><MaterialIcon name="check_circle" size={18} />{message}</p> : null}
      </div>
    </InstructorShell>
  )
}
