import { useEffect, useMemo, useState } from 'react'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { Badge, Button, Card, MaterialIcon, ProfileAvatar, StatusBadge } from '../../components/ui'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { fetchCourseSeasonRanges, type CourseSeasonRange } from '../../lib/api/courseSchedule'
import { useInstructorCourses } from '../../hooks/useInstructorCourses'
import { useInstructorSwimmers } from '../../hooks/useInstructorSwimmers'
import { INSTRUCTOR_ACCOUNT_PATH, INSTRUCTOR_COURSES_PATH, INSTRUCTOR_PAYMENT_PROVIDERS_PATH, INSTRUCTOR_PAYMENT_REPORTS_PATH, INSTRUCTOR_PAYMENT_SETTINGS_PATH, instructorEditCoursePath, instructorPaymentProviderPath, instructorPaymentReportsPath, type PaymentProviderSetupId } from '../../lib/appNavigation'
import { usePaymentState } from '../../lib/payments'

type ProviderId = PaymentProviderSetupId

const providers: Array<{
  id: ProviderId
  name: string
  icon: string
  description: string
  accent: string
}> = [
  {
    id: 'paypal',
    name: 'PayPal',
    icon: 'account_balance_wallet',
    description: 'Hosted checkout for families, with provider confirmation.',
    accent: 'bg-sky-50 text-sky-700',
  },
  {
    id: 'square',
    name: 'Square',
    icon: 'storefront',
    description: 'Hosted checkout and payment status events.',
    accent: 'bg-slate-100 text-slate-700',
  },
]

const activity = [
  { name: 'Ava Martínez', detail: 'Provider confirmation received · Foundations', amount: '$375', time: 'Today · 9:42 AM', tone: 'positive' as const },
  { name: 'Noah Johnson', detail: 'Hosted checkout opened · Refresher', amount: '$300', time: 'Yesterday · 4:18 PM', tone: 'neutral' as const },
  { name: 'Mia Thompson', detail: 'Provider confirmation pending · Foundations', amount: '$375', time: 'Yesterday · 8:00 AM', tone: 'attention' as const },
]

export function InstructorPaymentsPage() {
  const { user } = useAuth()
  const { navigate, goBack } = useAppPath()
  const paymentState = usePaymentState()
  const { courses, loading: coursesLoading, error: coursesError } = useInstructorCourses(user?.id)
  const { swimmers, loading: swimmersLoading, error: swimmersError, refresh: refreshSwimmers } = useInstructorSwimmers()
  const [seasonByCourseId, setSeasonByCourseId] = useState<Map<string, CourseSeasonRange>>(new Map())

  useEffect(() => {
    if (courses.length === 0) {
      setSeasonByCourseId(new Map())
      return
    }
    let cancelled = false
    void fetchCourseSeasonRanges(courses.map((course) => course.id))
      .then((ranges) => {
        if (!cancelled) setSeasonByCourseId(ranges)
      })
      .catch(() => {
        if (!cancelled) setSeasonByCourseId(new Map())
      })
    return () => {
      cancelled = true
    }
  }, [courses])

  const swimmersByCourseId = useMemo(() => {
    const grouped = new Map<string, typeof swimmers>()
    swimmers.forEach((swimmer) => {
      if (!swimmer.courseId) return
      const existing = grouped.get(swimmer.courseId) ?? []
      grouped.set(swimmer.courseId, [...existing, swimmer])
    })
    return grouped
  }, [swimmers])

  const connectedProviderCount = (['paypal', 'square'] as PaymentProviderSetupId[]).filter((providerId) => paymentState.connectedProviders[providerId]).length

  function money(value: number | null, currency = 'USD') {
    if (value == null) return 'Not set'
    return value.toLocaleString('en-US', { style: 'currency', currency })
  }

  function seasonLabel(courseId: string) {
    const season = seasonByCourseId.get(courseId)
    if (!season) return 'Schedule dates not set'
    const start = new Date(`${season.seasonStart}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    if (!season.seasonEnd) return `${start} · Ongoing`
    const end = new Date(`${season.seasonEnd}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    return `${start} – ${end}`
  }

  function studentName(student: { firstName: string; lastName: string }) {
    return `${student.firstName} ${student.lastName}`.trim()
  }

  return (
    <InstructorShell
      activeTab="payments"
      onNavigate={navigate}
      instructorName={user?.fullName ?? 'Instructor'}
      wideContent
      screenTitle="Payment center"
      onBack={() => goBack(INSTRUCTOR_ACCOUNT_PATH)}
    >
      <div className="flex flex-col gap-5 px-margin-screen pb-10 pt-5">
        <section className="rounded-2xl bg-gradient-to-br from-teal-800 to-cyan-700 p-6 text-white shadow-sm">
          <div className="flex flex-col gap-5">
            <div className="max-w-xl">
              <Badge tone="primary" className="bg-white/15 text-white">Payments workspace</Badge>
              <h2 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">Connect providers, then follow every payment.</h2>
              <p className="mt-2 text-sm leading-relaxed text-teal-50">
                Use hosted PayPal or Square checkout. SplashPass will show provider confirmation and webhook state without handling card details.
              </p>
              <Button size="md" variant="secondary" className="mt-4" onClick={() => navigate(INSTRUCTOR_PAYMENT_PROVIDERS_PATH)} leadingIcon={<MaterialIcon name="account_balance" size={18} />}>Connect a provider</Button>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            ['Provider connections', `${connectedProviderCount}/2`, 'account_balance', 'text-teal-700'],
            ['Awaiting confirmation', '1', 'schedule', 'text-amber-700'],
            ['Receipts available', '18', 'receipt_long', 'text-emerald-700'],
          ].map(([label, value, icon, color]) => (
            <Card key={label} variant="outline" className="gap-2 p-4">
              <MaterialIcon name={icon} size={22} className={color} />
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
              <p className="text-2xl font-extrabold tracking-tight text-slate-900">{value}</p>
            </Card>
          ))}
        </div>

        <section className="grid grid-cols-1 gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          <Card variant="outline">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                  <MaterialIcon name="hub" size={20} className="text-teal-700" />
                  Provider connections
                </h2>
                <p className="mt-1 text-sm text-slate-600">Review each provider’s authorization and hosted-checkout path before live accounts are linked.</p>
              </div>
              <StatusBadge tone="neutral">Sandbox preview</StatusBadge>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3">
              {providers.map((provider) => {
                const isConnected = paymentState.connectedProviders[provider.id]
                return (
                  <div key={provider.id} className="flex flex-col gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${provider.accent}`}>
                        <MaterialIcon name={provider.icon} size={22} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-slate-900">{provider.name}</p>
                          <StatusBadge tone={isConnected ? 'positive' : 'neutral'}>{isConnected ? 'Preview connected' : 'Not connected'}</StatusBadge>
                        </div>
                        <p className="mt-1 text-sm text-slate-600">{provider.description}</p>
                      </div>
                    </div>
                    <Button size="sm" variant={isConnected ? 'secondary' : 'primary'} onClick={() => navigate(instructorPaymentProviderPath(provider.id))}>
                      {isConnected ? 'Review setup' : 'Open setup'}
                    </Button>
                  </div>
                )
              })}
            </div>
            <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-slate-500">
              <MaterialIcon name="lock" size={16} className="mt-0.5 shrink-0" />
              Live OAuth and webhook verification will replace this preview. SplashPass will never ask instructors to paste provider passwords here.
            </p>
          </Card>

          <Card variant="outline">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                  <MaterialIcon name="notifications_active" size={20} className="text-teal-700" />
                  Provider event status
                </h2>
                <p className="mt-1 text-sm text-slate-600">Keep the handoff understandable from checkout through confirmation.</p>
              </div>
              <StatusBadge tone="neutral">Coming with API</StatusBadge>
            </div>
            <div className="mt-4 space-y-3">
              {[
                ['Hosted checkout', 'Opens on the provider site', 'open_in_new'],
                ['Webhook confirmation', 'Updates the SplashPass record', 'sync'],
                ['Pending or failed payment', 'Visible in reports for follow-up', 'priority_high'],
              ].map(([title, value, icon]) => (
                <div key={title} className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
                  <MaterialIcon name={icon} size={19} className="text-teal-700" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900">{title}</p>
                    <p className="text-xs text-slate-500">{value}</p>
                  </div>
                  <StatusBadge tone="neutral">Preview</StatusBadge>
                </div>
              ))}
            </div>
            <Button size="sm" variant="secondary" className="mt-4" onClick={() => navigate(INSTRUCTOR_PAYMENT_PROVIDERS_PATH)}>Review provider setup</Button>
          </Card>
        </section>

        <Card variant="outline">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <MaterialIcon name="calendar_month" size={20} className="text-teal-700" />
                Active courses
              </h2>
              <p className="mt-1 text-sm text-slate-600">Pricing lives on each Course. Review what families are charged and edit it directly from this table.</p>
            </div>
            <StatusBadge tone="neutral">{courses.length} courses</StatusBadge>
          </div>
          {coursesError ? <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{coursesError}</p> : null}
          {coursesLoading || swimmersLoading ? <p className="mt-4 text-sm text-slate-600">Loading active courses…</p> : courses.length === 0 ? <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center"><p className="font-semibold text-slate-900">No active courses yet</p><p className="mt-1 text-sm text-slate-600">Create a course first, then set its per-session price in the Course payment section.</p><Button size="sm" className="mt-4" onClick={() => navigate(INSTRUCTOR_COURSES_PATH)}>Open Courses</Button></div> : (
            <>
              <div className="mt-4 hidden overflow-x-auto md:block">
                <table className="w-full min-w-[760px] border-separate border-spacing-0 text-left text-sm">
                  <thead><tr className="text-xs uppercase tracking-wide text-slate-500"><th className="border-b border-slate-200 px-3 py-3 font-semibold">Course</th><th className="border-b border-slate-200 px-3 py-3 font-semibold">Price / session</th><th className="border-b border-slate-200 px-3 py-3 font-semibold">Enrollment</th><th className="border-b border-slate-200 px-3 py-3 font-semibold">Season</th><th className="border-b border-slate-200 px-3 py-3 font-semibold">Payment setup</th><th className="border-b border-slate-200 px-3 py-3" /></tr></thead>
                  <tbody>{courses.map((course) => { const enrolled = swimmersByCourseId.get(course.id)?.length ?? 0; const configured = course.price != null; return <tr key={course.id} className="align-top"><td className="border-b border-slate-100 px-3 py-4"><p className="font-bold text-slate-900">{course.name}</p><p className="mt-1 text-xs text-slate-500">{course.schedule_details ?? 'Schedule not set'}</p></td><td className="border-b border-slate-100 px-3 py-4"><p className="font-bold text-slate-900">{money(course.price, course.currency)}</p><p className="mt-1 text-xs text-slate-500">{course.currency} per scheduled session</p></td><td className="border-b border-slate-100 px-3 py-4 text-slate-700">{enrolled} / {course.max_capacity ?? '—'}</td><td className="border-b border-slate-100 px-3 py-4 text-xs text-slate-600">{seasonLabel(course.id)}</td><td className="border-b border-slate-100 px-3 py-4"><StatusBadge tone={configured ? 'positive' : 'attention'}>{configured ? 'Configured' : 'Needs pricing'}</StatusBadge><p className="mt-2 max-w-[180px] text-xs text-slate-500">{course.payment_terms_notes || 'No payment terms added'}</p></td><td className="border-b border-slate-100 px-3 py-4 text-right"><Button size="sm" variant="secondary" onClick={() => navigate(instructorEditCoursePath(course.id, { from: 'payments' }))}>Edit pricing</Button></td></tr> })}</tbody>
                </table>
              </div>
              <div className="mt-4 space-y-3 md:hidden">{courses.map((course) => { const enrolled = swimmersByCourseId.get(course.id)?.length ?? 0; const configured = course.price != null; return <div key={course.id} className="rounded-xl border border-slate-100 bg-slate-50 p-4"><div className="flex items-start justify-between gap-3"><div><p className="font-bold text-slate-900">{course.name}</p><p className="mt-1 text-xs text-slate-500">{course.schedule_details ?? 'Schedule not set'}</p></div><StatusBadge tone={configured ? 'positive' : 'attention'}>{configured ? 'Configured' : 'Needs pricing'}</StatusBadge></div><div className="mt-4 grid grid-cols-2 gap-3 text-sm"><div><p className="text-xs text-slate-500">Price / session</p><p className="font-bold text-slate-900">{money(course.price, course.currency)}</p></div><div><p className="text-xs text-slate-500">Enrollment</p><p className="font-semibold text-slate-900">{enrolled} / {course.max_capacity ?? '—'}</p></div><div className="col-span-2"><p className="text-xs text-slate-500">Season</p><p className="font-semibold text-slate-900">{seasonLabel(course.id)}</p></div></div><Button fullWidth size="sm" variant="secondary" className="mt-4" onClick={() => navigate(instructorEditCoursePath(course.id, { from: 'payments' }))}>Edit course pricing</Button></div> })}</div>
            </>
          )}
        </Card>

        <Card variant="outline">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900"><MaterialIcon name="person_search" size={20} className="text-teal-700" />Student payment views</h2>
              <p className="mt-1 text-sm text-slate-600">Open a student-focused report to review provider events, balances, and receipt context for one family record.</p>
            </div>
            <StatusBadge tone="neutral">{swimmers.length} students</StatusBadge>
          </div>
          {swimmersLoading ? <p className="mt-4 text-sm text-slate-600">Loading students…</p> : swimmersError ? <div className="mt-4 flex flex-col gap-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 sm:flex-row sm:items-center sm:justify-between"><span>{swimmersError}</span><Button size="sm" variant="secondary" onClick={() => { void refreshSwimmers() }}>Retry</Button></div> : swimmers.length === 0 ? <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center"><p className="font-semibold text-slate-900">No active students yet</p><p className="mt-1 text-sm text-slate-600">Students linked to your Courses will appear here when payment records are available.</p></div> : <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">{swimmers.map((student) => { const name = studentName(student); return <div key={student.childId} className="flex flex-col gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4 sm:flex-row sm:items-center"><div className="flex min-w-0 items-center gap-3"><ProfileAvatar firstName={student.firstName} lastName={student.lastName} size="sm" /><div className="min-w-0"><p className="truncate font-bold text-slate-900">{name}</p><p className="truncate text-sm text-teal-800">{student.courseLabel}</p><p className="truncate text-xs text-slate-500">Family contact: {student.parentName}</p></div></div><Button size="sm" variant="secondary" className="shrink-0 sm:ml-auto" onClick={() => navigate(instructorPaymentReportsPath({ childId: student.childId, studentName: name, courseName: student.courseLabel }))}>View payments</Button></div> })}</div>}
        </Card>

        <section className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_0.9fr]">
          <Card variant="outline">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900"><MaterialIcon name="receipt_long" size={20} className="text-teal-700" />Recent activity</h2>
                <p className="mt-1 text-sm text-slate-600">The latest payment and reminder events.</p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => navigate(INSTRUCTOR_PAYMENT_REPORTS_PATH)}>View reports</Button>
            </div>
            <div className="mt-3 divide-y divide-slate-100">
              {activity.map((item) => (
                <div key={`${item.name}-${item.time}`} className="flex items-center gap-3 py-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-sm font-bold text-teal-800">{item.name.split(' ').map((part) => part[0]).join('')}</span>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-900">{item.name}</p><p className="truncate text-xs text-slate-500">{item.detail} · {item.time}</p></div>
                <div className="text-right"><p className="font-bold text-slate-900">{item.amount}</p><StatusBadge tone={item.tone}>{item.tone === 'positive' ? 'Provider confirmed' : item.tone === 'neutral' ? 'Checkout opened' : 'Awaiting confirmation'}</StatusBadge></div>
                </div>
              ))}
            </div>
          </Card>

          <Card variant="outline" className="bg-teal-50/60">
            <MaterialIcon name="analytics" size={24} className="text-teal-700" />
            <h2 className="text-lg font-bold text-slate-900">Reports for your next review</h2>
            <p className="text-sm leading-relaxed text-slate-600">Review hosted checkout attempts, provider confirmations, pending events, fees, refunds, and receipts.</p>
            <div className="mt-auto flex flex-col gap-2 sm:flex-row">
              <Button size="md" leadingIcon={<MaterialIcon name="download" size={18} />} onClick={() => navigate(INSTRUCTOR_PAYMENT_REPORTS_PATH)}>Open payment reports</Button>
              <Button size="md" variant="secondary" leadingIcon={<MaterialIcon name="tune" size={18} />} onClick={() => navigate(INSTRUCTOR_PAYMENT_SETTINGS_PATH)}>Billing settings</Button>
            </div>
          </Card>
        </section>

      </div>
    </InstructorShell>
  )
}
