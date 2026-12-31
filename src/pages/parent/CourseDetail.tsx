import { useStudentWords } from '../../contexts/useStudentWords'
import { PAYMENTS_DEMO } from '../../lib/paymentMode'
import { SkeletonCards, SkeletonLine, SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { useEffect, useMemo, useState } from 'react'
import { CourseSessions } from '../../components/parent/schedule/CourseSessions'
import { SectionHeader } from '../../components/common/SectionHeader'
import { wavePhaseFor } from '../../components/graphics/wavePhaseFor'
import { CourseContextBanner } from '../../components/home/CourseContextBanner'
import { ParentShell } from '../../components/navigation/ParentShell'
import { checkoutLink, paymentProviders } from '../../lib/paymentLinks'
import { Badge, Button, MaterialIcon, ProfileAvatar } from '../../components/ui'
import { useAuth } from '../../hooks/useAuth'
import { useParentSwimmers } from '../../hooks/useParentSwimmers'
import { fetchParentCourseForms, fetchParentCourseInviteCode, formComplianceKey } from '../../lib/api/forms'
import { fetchBillingWorkspace } from '../../lib/api/billing'
import { fetchBookingPrice } from '../../lib/api/bookingRequests'
import { getCoursePaymentMethods } from '../../lib/api/profile'
import { PARENT_COURSES_PATH, parentBackTarget, parentSwimmerCoursePath, parentWaiverPath } from '../../lib/appNavigation'
import { bookingPriceLabel, effectiveCurrency, effectivePrice, money } from '../../lib/billing'
import { directionsUrl } from '../../lib/directions'
import { useLoaded } from '../../hooks/useLoaded'
import { useAppPath } from '../../hooks/useAppPath'
import { clearSignedNotice, readSignedNotice } from '../../lib/questionnaireNotice'
import { accentForCourse } from '../../lib/courseAccent'
import { formatSeasonRangeLabel, parentEnrollmentTimeLabel } from '../../lib/courseSchedule'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import type { ParentEnrollment, ParentSwimmer } from '../../lib/api/swimmers'
import type { ParentCourseForm } from '../../types/questionnaire'
import type { PaymentMethod } from '../../types/database'
import { cn } from '../../lib/cn'

interface CourseDetailProps {
  childId: string
  courseId: string
  onBack: () => void
  onNavigate: (path: string) => void
}

function seasonProgress(start: string | null, end: string | null): { percent: number; label: string } | null {
  if (!start || !end) return null
  const from = new Date(`${start.slice(0, 10)}T00:00:00`)
  const to = new Date(`${end.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from) return null
  const now = Date.now()
  const percent = Math.min(100, Math.max(0, Math.round(((now - from.getTime()) / (to.getTime() - from.getTime())) * 100)))
  const weeksLeft = Math.max(0, Math.ceil((to.getTime() - now) / (7 * 24 * 60 * 60 * 1000)))
  return { percent, label: weeksLeft === 1 ? '1 week left' : `${weeksLeft} weeks left` }
}

export function CourseDetail({ childId, courseId, onBack, onNavigate }: CourseDetailProps) {
  const words = useStudentWords()
  const { user } = useAuth()
  const { search, replace } = useAppPath()
  const { swimmers, loading, error, refresh } = useParentSwimmers(user?.id)
  const [forms, setForms] = useState<ParentCourseForm[] | null>(null)
  const [formsError, setFormsError] = useState(false)
  const [formsAttempt, setFormsAttempt] = useState(0)
  const [courseCode, setCourseCode] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(() => readSignedNotice())
  useEffect(() => clearSignedNotice(), [])
  const [actionError, setActionError] = useState<string | null>(null)
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([])
  const [paymentLoading, setPaymentLoading] = useState(true)
  const [paymentError, setPaymentError] = useState<string | null>(null)

  const match = useMemo(() => {
    const kids: ParentSwimmer[] = []
    let student: ParentSwimmer | null = null
    let enrollment: ParentEnrollment | null = null
    for (const swimmer of swimmers) {
      const row = swimmer.enrollments.find((item) => item.courseId === courseId && item.status !== 'inactive')
      if (!row) continue
      kids.push(swimmer)
      if (swimmer.id === childId || !enrollment) {
        student = swimmer
        enrollment = row
      }
    }
    return { enrollment, kids, student }
  }, [childId, courseId, swimmers])

  const season = match.enrollment
    ? formatSeasonRangeLabel(match.enrollment.seasonStart, match.enrollment.seasonEnd)
    : null
  const progress = match.enrollment
    ? seasonProgress(match.enrollment.seasonStart, match.enrollment.seasonEnd)
    : null
  const signedCount = forms?.filter((form) => form.signed).length ?? 0

  const [paymentCourse, setPaymentCourse] = useState(courseId)
  if (paymentCourse !== courseId) {
    setPaymentCourse(courseId)
    setPaymentLoading(true)
    setPaymentMethods([])
    setPaymentError(null)
  }

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const methods = await getCoursePaymentMethods(courseId)
        if (!cancelled) setPaymentMethods(methods)
      } catch (err) {
        if (!cancelled) setPaymentError(formatAppError(err))
      } finally {
        if (!cancelled) setPaymentLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [courseId])

  // An online booking is paid once, and an instructor can set one student's own price.
  const { data: price } = useLoaded(user && match.enrollment && match.student ? [match.student.id, courseId].join() : null, async () => {
    const [booked, billing] = await Promise.all([
      fetchBookingPrice(user!.id, match.student!.id, courseId).catch(() => null),
      fetchBillingWorkspace().catch(() => []),
    ])
    const own = billing.find(row => row.childId === match.student!.id && row.courseId === courseId)
    return { booked, own: own?.pricing?.amount != null ? money(effectivePrice(own), effectiveCurrency(own)) : null }
  })

  async function copyPaymentInfo(method: PaymentMethod) {
    const details = [method.account_identifier, method.instructions].filter(Boolean).join('\n')
    try {
      await navigator.clipboard.writeText(details)
      setToast('Payment details copied')
    } catch {
      setActionError('Could not copy payment details on this device.')
    }
  }

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2400)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    let cancelled = false
    void fetchParentCourseInviteCode(courseId).then(code => { if (!cancelled) setCourseCode(code) }).catch(() => { if (!cancelled) setActionError('Could not load the course code. Retry by reopening this course.') })
    return () => {
      cancelled = true
    }
  }, [courseId])

  const studentId = match.student?.id
  useEffect(() => {
    if (!studentId) return
    let cancelled = false
    void fetchParentCourseForms([{ childId: studentId, courseId }])
      .then(map => {
        if (cancelled) return
        // The daily check-in lives on Today; it is not a one-time course form.
        setForms((map.get(formComplianceKey(studentId, courseId)) ?? []).filter(form => !form.isDailyBuds))
        setFormsError(false)
      })
      .catch(() => { if (!cancelled) setFormsError(true) })
    return () => { cancelled = true }
  }, [courseId, studentId, formsAttempt])

  async function copyCode() {
    if (!courseCode) return
    try {
      await navigator.clipboard.writeText(courseCode)
      setToast('Course code copied.')
    } catch {
      setToast(courseCode)
    }
  }

  return (
    <ParentShell activePath={PARENT_COURSES_PATH} onNavigate={onNavigate} screenTitle="Course details" onBack={onBack}>
      {loading ? (
        <SkeletonCards layout="course" count={1} label="Loading course…" />
      ) : error ? (
        <div role="alert" className="grid justify-items-start gap-3 py-6"><p className="text-body-md text-error">{parentErrorMessage(error)}</p><Button type="button" variant="secondary" onClick={() => void refresh()}>Try again</Button></div>
      ) : !match.enrollment ? (
        <div className="flex flex-col items-start gap-3 pb-8">
          <p className="text-body-md text-on-surface-variant">None of your {words.many} are in this course.</p>
          <Button type="button" variant="secondary" className="rounded-lg" onClick={() => onNavigate(PARENT_COURSES_PATH)}>
            Back to courses
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-6 pb-10 pt-5">
          {match.kids.length > 1 ? (
            <nav aria-label={`${words.Many} in this course`} className="flex flex-wrap gap-2">
              {match.kids.map(kid => (
                <button key={kid.id} type="button" aria-current={kid.id === studentId ? 'page' : undefined}
                  onClick={() => replace(parentSwimmerCoursePath(kid.id, courseId, { from: parentBackTarget(search, PARENT_COURSES_PATH) }))}
                  className={cn('min-h-11 rounded-full px-4 text-sm font-semibold', kid.id === studentId ? 'bg-primary text-on-primary' : 'border border-border bg-white text-on-surface')}>
                  {kid.firstName}
                </button>
              ))}
            </nav>
          ) : null}
          <CourseContextBanner
            driftWaves
            accent={accentForCourse(courseId)}
            title={match.enrollment.courseName ?? 'Course'}
            pill={match.student ? `${match.student.firstName} ${match.student.lastName}`.trim() : 'Course'}
            subtitle={parentEnrollmentTimeLabel(match.enrollment)}
            wavePhase={wavePhaseFor(courseId)}
          />

          <CourseSessions key={studentId} childId={match.student!.id} courseId={courseId} enrollment={match.enrollment} onNavigate={onNavigate} />

          <section className="flex flex-col gap-3">
            <SectionHeader
              title={PAYMENTS_DEMO ? 'Price' : 'Pay your instructor'}
              description={PAYMENTS_DEMO ? undefined : `Pay ${match.enrollment.instructorName || 'your instructor'} directly using their payment details.`}
            />
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-container text-primary">
                    <MaterialIcon name="attach_money" size={22} />
                  </div>
                  <div className="min-w-0">
                    {!price ? <SkeletonLine label="Loading price…" /> : <>
                      {price.booked != null && <>
                        <p className="text-label-md text-on-surface">Booking price</p>
                        <p className="text-body-sm text-on-surface-variant">{bookingPriceLabel(price.booked, 'USD')}</p>
                      </>}
                      {(price.booked == null || price.own) && <>
                        <p className="text-label-md text-on-surface">Price per Session</p>
                        <p className="text-body-sm text-on-surface-variant">
                          {price.own ?? (match.enrollment.price != null ? money(match.enrollment.price, match.enrollment.currency) : 'Price not set')}
                        </p>
                      </>}
                    </>}
                  </div>
                </div>
                {match.enrollment?.paymentTermsNotes ? (
                  <p className="whitespace-pre-line break-words text-body-sm text-on-surface-variant">{match.enrollment.paymentTermsNotes}</p>
                ) : null}
              </div>

              {PAYMENTS_DEMO ? null : paymentLoading ? (
                <SkeletonRows count={1} label="Loading payment options…" />
              ) : paymentError ? (
                <p className="text-body-sm text-error">{parentErrorMessage(paymentError)}</p>
              ) : paymentMethods.length === 0 ? (
                <p className="text-body-sm text-on-surface-variant">Ask your instructor how to pay. They haven’t shared a payment method yet.</p>
              ) : (
                <div className="flex flex-col gap-3">
                  {paymentMethods.map((method, index) => (
                    <div key={index} className="flex flex-col gap-2 rounded-2xl bg-surface-container-low p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="flex size-8 items-center justify-center rounded-lg bg-surface-container-high text-primary">
                            <MaterialIcon name="payment" size={18} />
                          </div>
                          <span className="text-label-md text-on-surface">{paymentProviders[method.provider]}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyPaymentInfo(method)}
                          className="inline-flex min-h-11 items-center gap-1 rounded-lg bg-primary-fixed px-2.5 text-label-sm text-on-primary-fixed-variant"
                        >
                          <MaterialIcon name="content_copy" size={16} />
                          Copy
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-body-sm text-on-surface-variant">Account:</span>
                        <span className="min-w-0 break-all font-mono text-body-sm text-on-surface">{method.account_identifier}</span>
                      </div>
                      {method.instructions ? (
                        <p className="text-body-sm text-on-surface-variant">Note: {method.instructions}</p>
                      ) : null}
                      {checkoutLink(method) ? (
                        <a
                          href={checkoutLink(method)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-label-md text-on-primary"
                        >
                          <MaterialIcon name="open_in_new" size={18} />
                          Pay via {paymentProviders[method.provider]}
                        </a>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}

            </div>
          </section>

          <section className="flex flex-col gap-3">
            <SectionHeader
              title="Forms & waivers"
              meta={forms?.length ? (
                <Badge tone={signedCount === forms.length ? 'success' : 'warning'}>{signedCount} of {forms.length} signed</Badge>
              ) : null}
            />
            <div className="flat-list">
              {formsError ? (
                <div role="alert" className="grid justify-items-start gap-2">
                  <p className="text-body-sm text-error">Couldn’t load the forms for this course.</p>
                  <Button type="button" variant="secondary" size="sm" onClick={() => { setFormsError(false); setFormsAttempt(n => n + 1) }}>Try again</Button>
                </div>
              ) : !forms ? (
                <SkeletonRows count={1} label="Loading forms" />
              ) : forms.length === 0 ? (
                <p className="text-body-sm text-on-surface-variant">No forms to sign for this course.</p>
              ) : (
                forms.map((form) => (
                  <div key={form.templateId} className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={cn(
                          'flex size-10 shrink-0 items-center justify-center rounded-xl',
                          form.signed ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900',
                        )}
                      >
                        <MaterialIcon name={form.signed ? 'task_alt' : 'assignment_late'} size={20} filled />
                      </div>
                      <div className="min-w-0">
                        <p className="break-words text-label-md text-on-surface">{form.title}</p>
                        <p className="text-body-sm text-on-surface-variant">
                          {form.signed
                            ? `Signed${form.signedAt ? ` ${new Date(form.signedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}`
                            : 'Needs your signature'}
                        </p>
                      </div>
                    </div>
                    {form.signed ? <Badge tone="success">Signed</Badge> : (
                      <Button type="button" size="sm" aria-label={`Sign ${form.title}`}
                        onClick={() => onNavigate(parentWaiverPath(match.student!.id, form.templateId, courseId))}>Sign</Button>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <SectionHeader title="Course details" />
            <div>
              <div className="flex items-center gap-3">
                  <ProfileAvatar name={match.enrollment.instructorName ?? 'Instructor'} size="lg" />
                <div>
                  <h4 className="text-label-lg text-on-surface">{match.enrollment.instructorName?.trim() || 'Instructor'}</h4>
                  <p className="text-body-sm text-on-surface-variant">Instructor</p>
                </div>
              </div>
            </div>

            <div className="flat-row flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-container text-primary">
                <MaterialIcon name="location_on" size={24} />
              </div>
              <div>
                <h4 className="text-label-lg text-on-surface">Location</h4>
                <p className="text-body-md text-on-surface-variant">{match.enrollment.location?.trim() || 'Location not set'}</p>
                {directionsUrl(match.enrollment.location) ? <a href={directionsUrl(match.enrollment.location)!} target="_blank" rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-sky-800 underline"><MaterialIcon name="directions" size={18} />Get directions</a> : null}
              </div>
            </div>

            <div className="flat-row flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-container text-primary">
                <MaterialIcon name="date_range" size={24} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-label-lg text-on-surface">Season dates</h4>
                  {progress ? (
                    <span className="rounded-full bg-secondary-container px-2 py-0.5 text-label-sm text-on-secondary-container">
                      {progress.label}
                    </span>
                  ) : null}
                </div>
                <p className="text-body-md text-on-surface-variant">{season?.replace(/^Season:\s*/, '') || 'Season dates not set'}</p>
                {progress ? (
                  <>
                    <div role="progressbar" aria-label="Season progress" aria-valuenow={progress.percent} className="mt-2.5 h-2 overflow-hidden rounded-full bg-surface-container">
                      <div className="h-full rounded-full bg-secondary" style={{ width: `${progress.percent}%` }} />
                    </div>
                  </>
                ) : null}
              </div>
            </div>

            {courseCode ? (
              <div className="flat-row flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-container text-primary">
                    <MaterialIcon name="tag" size={22} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-body-sm text-on-surface-variant">Course code</p>
                    <p className="font-mono text-headline-sm text-on-surface">{courseCode}</p>
                  </div>
                </div>
                <button type="button" className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-primary-fixed px-3.5 text-label-md text-on-primary-fixed-variant" onClick={() => void copyCode()}>
                  <MaterialIcon name="content_copy" size={18} />
                  Copy code
                </button>
              </div>
            ) : null}
          </section>


        </div>
      )}

      {actionError ? <p role="alert" className="text-body-sm text-error">{parentErrorMessage(actionError)}</p> : null}

      {toast ? (
        <div className="pointer-events-none fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] max-w-[90vw] left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-inverse-surface px-4 py-2.5 text-label-md text-inverse-on-surface shadow-lg" role="status">
          <MaterialIcon name="check_circle" size={18} className="text-secondary-fixed" />
          {toast}
        </div>
      ) : null}
    </ParentShell>
  )
}
