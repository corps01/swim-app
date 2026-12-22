import { SkeletonCards, SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { useEffect, useMemo, useState } from 'react'
import { SectionHeader } from '../../components/common/SectionHeader'
import { wavePhaseFor } from '../../components/graphics/wavePhaseFor'
import { CourseContextBanner } from '../../components/home/CourseContextBanner'
import { ParentShell } from '../../components/navigation/ParentShell'
import { checkoutLink, paymentProviders } from '../../lib/paymentLinks'
import { Badge, Button, MaterialIcon, ProfileAvatar } from '../../components/ui'
import { useAuth } from '../../hooks/useAuth'
import { useParentSwimmers } from '../../hooks/useParentSwimmers'
import { fetchParentCourseForms, fetchParentCourseInviteCode, formComplianceKey } from '../../lib/api/forms'
import { getCoursePaymentMethods } from '../../lib/api/profile'
import { PARENT_COURSES_PATH, parentWaiverPath } from '../../lib/appNavigation'
import { accentForCourse } from '../../lib/courseAccent'
import { formatSeasonRangeLabel, parentEnrollmentTimeLabel } from '../../lib/courseSchedule'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import type { SwimmerCourseEnrollment, SwimmerRosterEntry } from '../../lib/swimmers'
import type { ParentCourseForm } from '../../types/questionnaire'
import type { PaymentMethod } from '../../types/database'
import { cn } from '../../lib/cn'

interface CourseDetailProps {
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

export function CourseDetail({ courseId, onBack, onNavigate }: CourseDetailProps) {
  const { user } = useAuth()
  const { swimmers, loading, error } = useParentSwimmers(user?.id)
  const [forms, setForms] = useState<Array<ParentCourseForm & { unsignedChildId: string | null }>>([])
  const [courseCode, setCourseCode] = useState<string | null>(null)
  const [signedAtByTemplate, setSignedAtByTemplate] = useState<Map<string, string>>(new Map())
  const [toast, setToast] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([])
  const [paymentLoading, setPaymentLoading] = useState(true)
  const [paymentError, setPaymentError] = useState<string | null>(null)

  const match = useMemo(() => {
    const kids: SwimmerRosterEntry[] = []
    let enrollment: SwimmerCourseEnrollment | null = null
    for (const swimmer of swimmers) {
      const row = swimmer.enrollments.find((item) => item.courseId === courseId && item.status !== 'inactive')
      if (!row) continue
      kids.push(swimmer)
      enrollment ??= row
    }
    return { enrollment, kids }
  }, [courseId, swimmers])

  const season = match.enrollment
    ? formatSeasonRangeLabel(match.enrollment.seasonStart, match.enrollment.seasonEnd)
    : null
  const progress = match.enrollment
    ? seasonProgress(match.enrollment.seasonStart, match.enrollment.seasonEnd)
    : null
  const signedCount = forms.filter((form) => form.signed).length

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

  useEffect(() => {
    const kids = match.kids
    if (kids.length === 0) return
    let cancelled = false
    void fetchParentCourseForms(kids.map((child) => ({ childId: child.id, courseId })))
      .then(async (map) => {
        if (cancelled) return
        const byTemplate = new Map<string, ParentCourseForm & { unsignedChildId: string | null }>()
        for (const child of kids) {
          for (const form of map.get(formComplianceKey(child.id, courseId)) ?? []) {
            const existing = byTemplate.get(form.templateId)
            if (!existing) {
              byTemplate.set(form.templateId, {
                ...form,
                unsignedChildId: form.signed ? null : child.id,
              })
              continue
            }
            existing.signed = existing.signed && form.signed
            if (form.signedAt && (!existing.signedAt || form.signedAt > existing.signedAt)) existing.signedAt = form.signedAt
            if (!form.signed && !existing.unsignedChildId) existing.unsignedChildId = child.id
          }
        }
        setForms([...byTemplate.values()])
        setSignedAtByTemplate(new Map([...byTemplate].flatMap(([templateId, form]) => form.signedAt ? [[templateId, form.signedAt] as [string, string]] : [])))
      })
      .catch(() => {
        if (!cancelled) setForms([])
      })
    return () => {
      cancelled = true
    }
  }, [courseId, match.kids])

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
        <p role="alert" className="pb-8 text-body-md text-error">{parentErrorMessage(error)}</p>
      ) : !match.enrollment ? (
        <div className="flex flex-col items-start gap-3 pb-8">
          <p className="text-body-md text-on-surface-variant">None of your students are in this course.</p>
          <Button type="button" variant="secondary" className="rounded-full" onClick={() => onNavigate(PARENT_COURSES_PATH)}>
            Back to courses
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4 pb-10 pt-4">
          <CourseContextBanner
            driftWaves
            accent={accentForCourse(courseId)}
            title={match.enrollment.courseName ?? 'Course'}
            pill="Course"
            subtitle={parentEnrollmentTimeLabel(match.enrollment)}
            wavePhase={wavePhaseFor(courseId)}
          />

          <section className="flex flex-col gap-3">
            <SectionHeader
              eyebrow="Payment"
              title="Pay your instructor"
              description={`Pay ${match.enrollment.instructorName || 'your instructor'} directly using their payment details.`}
            />
            <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface-container-low p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-surface-container text-primary">
                    <MaterialIcon name="attach_money" size={22} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-label-md text-on-surface">Course fee</p>
                    <p className="text-body-sm text-on-surface-variant">
                      {match.enrollment.price != null ? `${match.enrollment.price.toFixed(2)} ${match.enrollment.currency}` : 'Price not set'}
                    </p>
                  </div>
                </div>
                {match.enrollment?.paymentTermsNotes ? (
                  <Badge tone="neutral">
                    {match.enrollment.paymentTermsNotes}
                  </Badge>
                ) : null}
              </div>

              {paymentLoading ? (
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
              eyebrow="Paperwork"
              title="Course waivers"
              description={forms.length === 0 ? 'No waivers are assigned to this course.' : undefined}
              meta={
                forms.length > 0 ? (
                  <Badge tone="success">
                    {signedCount} of {forms.length} signed
                  </Badge>
                ) : null
              }
            />
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              {forms.length === 0 ? (
                <p className="text-body-sm text-on-surface-variant">No waivers are assigned to this course.</p>
              ) : (
                forms.map((form) => (
                  <div key={form.templateId} className="flex items-center justify-between gap-3 rounded-2xl bg-surface-container-low p-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={cn(
                          'flex size-10 shrink-0 items-center justify-center rounded-xl',
                          form.signed ? 'bg-secondary-container text-on-secondary-container' : 'bg-tertiary-fixed text-on-tertiary-fixed',
                        )}
                      >
                        <MaterialIcon name={form.signed ? 'task_alt' : 'assignment_late'} size={20} filled />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-label-md text-on-surface">{form.title}</p>
                        <p className="text-body-sm text-on-surface-variant">
                          {form.signed
                            ? `Signed${signedAtByTemplate.get(form.templateId) ? ` ${new Date(signedAtByTemplate.get(form.templateId)!).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}`
                            : 'Sign required'}
                        </p>
                      </div>
                    </div>
                    <Badge
                      tone={form.signed ? 'success' : 'warning'}
                      onClick={
                        !form.signed && form.unsignedChildId
                          ? () =>
                              onNavigate(
                                parentWaiverPath(form.unsignedChildId!, form.templateId, courseId),
                              )
                          : undefined
                      }
                    >
                      {form.signed ? 'Signed' : 'Sign required'}
                    </Badge>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <SectionHeader eyebrow="About" title="Course details" description="Instructor, location, and season." />
            <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <div className="flex items-center gap-3">
                  <ProfileAvatar name={match.enrollment.instructorName ?? 'Instructor'} size="lg" />
                <div>
                  <h4 className="text-headline-sm text-on-surface">{match.enrollment.instructorName?.trim() || 'Instructor'}</h4>
                  <p className="text-body-sm text-on-surface-variant">Lead instructor</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button type="button" className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-surface-container text-label-md text-primary" onClick={() => setToast('Messaging the instructor isn’t available yet.')}>
                  <MaterialIcon name="chat" size={20} />
                  Message
                </button>
                <button type="button" className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-surface-container text-label-md text-primary" onClick={() => setToast('Instructor email isn’t on file yet.')}>
                  <MaterialIcon name="mail" size={20} />
                  Email instructor
                </button>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-surface-container text-primary">
                <MaterialIcon name="location_on" size={24} />
              </div>
              <div>
                <h4 className="text-label-lg text-on-surface">Location</h4>
                <p className="text-body-md text-on-surface-variant">{match.enrollment.location?.trim() || 'Location not set'}</p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-secondary-container/50 text-secondary">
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
                    <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-surface-container">
                      <div className="h-full rounded-full bg-secondary" style={{ width: `${progress.percent}%` }} />
                    </div>
                    <p className="mt-1.5 text-body-sm font-semibold text-secondary">{progress.percent}% of the season</p>
                  </>
                ) : null}
              </div>
            </div>

            {courseCode ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-surface-container text-primary">
                    <MaterialIcon name="tag" size={22} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-body-sm text-on-surface-variant">Course code</p>
                    <p className="truncate font-mono text-headline-sm tracking-wide text-on-surface">{courseCode}</p>
                  </div>
                </div>
                <button type="button" className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-primary-fixed px-3.5 text-label-md text-on-primary-fixed-variant" onClick={() => void copyCode()}>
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
