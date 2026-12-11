import { useEffect, useState, type FormEvent } from 'react'
import { RoleFlowLayout } from '../../components/layout/RoleFlowLayout'
import { useAppPath } from '../../hooks/useAppPath'
import { instructorCourseDetailPath, instructorCourseTypesPath, instructorLocationsPath } from '../../lib/appNavigation'
import {
  CourseScheduleFormFields,
  scheduleFormValuesFromInput,
  scheduleInputFromFormValues,
  type CourseScheduleFormValues,
} from '../../components/instructor/CourseScheduleFormFields'
import { useAuth } from '../../hooks/useAuth'
import {
  fetchCourseScheduleRules,
  scheduleInputFromRules,
} from '../../lib/api/courseSchedule'
import { fetchInstructorCourse, updateInstructorCourseWithSchedule } from '../../lib/api/courses'
import { parseSlotInterval, validateCourseSchedule } from '../../lib/courseSchedule'
import { courseMeetingDayCount } from '../../lib/courseSchedule'
import { estimateCourseTotal, validateCoursePaymentSchedule } from '../../lib/coursePaymentSchedule'
import { formatAppError } from '../../lib/errors'
import { AlertMessage, Button, MaterialIcon } from '../../components/ui'
import { fetchInstructorLocations, type InstructorLocation } from '../../lib/api/instructorLocations'
import { fetchCourseTypes } from '../../lib/api/courseTypes'
import type { CourseType } from '../../types/course'

interface InstructorEditCoursePageProps {
  courseId: string
  onBack: () => void
}

export function InstructorEditCoursePage({ courseId, onBack }: InstructorEditCoursePageProps) {
  const { user } = useAuth()
  const instructorId = user?.id

  const [name, setName] = useState('')
  const [scheduleValues, setScheduleValues] = useState<CourseScheduleFormValues | null>(null)
  const [price, setPrice] = useState<string>('')
  const [paymentTermsNotes, setPaymentTermsNotes] = useState<string | null>(null)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedMessage, setSavedMessage] = useState<string | null>(null)
  const [locations, setLocations] = useState<InstructorLocation[]>([])
  const [locationsError, setLocationsError] = useState<string | null>(null)
  const [locationsLoading, setLocationsLoading] = useState(false)
  const [courseTypes, setCourseTypes] = useState<CourseType[]>([])
  const [courseTypesLoading, setCourseTypesLoading] = useState(false)
  const [courseTypesError, setCourseTypesError] = useState<string | null>(null)
  const { navigate } = useAppPath()

  useEffect(() => {
    if (!instructorId) return
    let cancelled = false
    setLocationsLoading(true)
    void fetchInstructorLocations(instructorId).then(rows => { if (!cancelled) { setLocations(rows); setLocationsError(null) } }).catch(err => { if (!cancelled) setLocationsError(formatAppError(err)) }).finally(() => { if (!cancelled) setLocationsLoading(false) })
    return () => { cancelled = true }
  }, [instructorId])

  useEffect(() => {
    if (!instructorId) return
    let cancelled = false
    setCourseTypesLoading(true)
    void fetchCourseTypes(instructorId).then(rows => { if (!cancelled) { setCourseTypes(rows); setCourseTypesError(null) } }).catch(err => { if (!cancelled) setCourseTypesError(formatAppError(err)) }).finally(() => { if (!cancelled) setCourseTypesLoading(false) })
    return () => { cancelled = true }
  }, [instructorId])

  useEffect(() => {
    const state = window.history.state as { splashpass?: boolean; depth?: number; courseDraft?: { kind?: string; courseId?: string; name?: string; scheduleValues?: CourseScheduleFormValues; price?: string; paymentTermsNotes?: string | null; selectedLocationId?: string; selectedCourseTypeId?: string; focusLocation?: boolean } } | null
    if (!state?.splashpass || state.courseDraft?.kind !== 'edit' || state.courseDraft.courseId !== courseId) return
    const draft = state.courseDraft
    if (draft.name !== undefined) setName(draft.name)
    if (draft.scheduleValues) setScheduleValues(draft.scheduleValues)
    if (draft.price !== undefined) setPrice(draft.price)
    if (draft.paymentTermsNotes !== undefined) setPaymentTermsNotes(draft.paymentTermsNotes)
    if (draft.focusLocation) requestAnimationFrame(() => document.getElementById('course-location-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    if (draft.selectedLocationId && instructorId) void fetchInstructorLocations(instructorId).then(rows => {
      setLocations(rows)
      const selected = rows.find(location => location.id === draft.selectedLocationId)
      if (selected) setScheduleValues(current => current ? { ...current, location: selected.name } : current)
    }).catch(err => setLocationsError(formatAppError(err)))
    if (draft.selectedCourseTypeId && instructorId) void fetchCourseTypes(instructorId).then(rows => {
      setCourseTypes(rows)
      const selected = rows.find(type => type.id === draft.selectedCourseTypeId)
      if (selected) setScheduleValues(current => current ? { ...current, course_type_id: selected.id, ...(selected.duration_minutes ? { slotIntervalMinutes: selected.duration_minutes } : {}) } : current)
    }).catch(err => setCourseTypesError(formatAppError(err)))
    window.history.replaceState({ splashpass: true, depth: state.depth }, '', window.location.href)
  }, [courseId, instructorId])

  function addLocation() {
    const returnTo = `${window.location.pathname}${window.location.search}`
    navigate(instructorLocationsPath(returnTo))
    window.history.replaceState({ ...(window.history.state ?? {}), courseDraft: { kind: 'edit', courseId, name, scheduleValues, price, paymentTermsNotes, focusLocation: true } }, '', window.location.href)
  }

  function manageCourseTypes() {
    const returnTo = `${window.location.pathname}${window.location.search}`
    navigate(instructorCourseTypesPath(returnTo))
    window.history.replaceState({ ...(window.history.state ?? {}), courseDraft: { kind: 'edit', courseId, name, scheduleValues, price, paymentTermsNotes } }, '', window.location.href)
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setScheduleValues(null)
      setError(null)
      try {
        const courseRow = await fetchInstructorCourse(courseId)
        if (!courseRow || courseRow.instructor_id !== instructorId) {
          throw new Error('Course not found.')
        }
        const rules = await fetchCourseScheduleRules(courseId)
        const schedule = scheduleInputFromRules(rules)
        if (cancelled) return

        setName(courseRow.name)
        setPrice(courseRow.price == null ? '' : String(courseRow.price))
        setPaymentTermsNotes(courseRow.payment_terms_notes || null)
        const paymentEstimate = courseMeetingDayCount(schedule?.daysOfWeek ?? [], schedule?.seasonStart ?? null, schedule?.seasonEnd ?? null) ?? 1
        const defaultPaymentSchedule = { kind: 'percent' as const, totalAmount: (courseRow.price ?? 0) * paymentEstimate, estimatedSessionCount: paymentEstimate, stages: [{ name: 'Payment 1', value: 100, dueRule: 'enrollment' as const, daysBefore: 0 }] }
        const paymentSchedule = courseRow.payment_schedule ?? defaultPaymentSchedule
        const interval = parseSlotInterval(courseRow.slot_interval_minutes)
        if (schedule) {
          setScheduleValues(
            { ...scheduleFormValuesFromInput({ ...schedule, slotIntervalMinutes: interval }, courseRow.location ?? '', courseRow.timezone), maxCapacity: courseRow.max_capacity, price: courseRow.price == null ? '' : String(courseRow.price), payment_schedule: paymentSchedule, course_type_id: courseRow.course_type_id }
          )
        } else {
          setScheduleValues({
            timezone: courseRow.timezone,
            maxCapacity: courseRow.max_capacity,
            location: courseRow.location ?? '',
            laneDetail: '',
            daysOfWeek: [],
            startTime: '16:00',
            endTime: '16:45',
            seasonStart: '',
            seasonEnd: '',
            slotIntervalMinutes: interval,
            price: courseRow.price == null ? '' : String(courseRow.price),
            payment_schedule: paymentSchedule,
            course_type_id: courseRow.course_type_id,
          })
        }
      } catch (err) {
        if (!cancelled) setError(formatAppError(err))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [courseId, instructorId, loadAttempt])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setSavedMessage(null)

    if (!instructorId || !scheduleValues) return
    if (!name.trim()) {
      setError('Course name is required.')
      return
    }

    const schedule = scheduleInputFromFormValues(scheduleValues)
    const scheduleError = validateCourseSchedule(schedule, scheduleValues.maxCapacity)
    if (scheduleError) {
      setError(scheduleError)
      return
    }
    const numericPrice = price.trim() ? Number(price) : null
    if (numericPrice != null && (!Number.isFinite(numericPrice) || numericPrice < 0 || Math.round(numericPrice * 100) !== numericPrice * 100)) { setError('Enter a nonnegative price with up to two decimal places.'); return }
    const estimate = estimateCourseTotal(numericPrice, courseMeetingDayCount(scheduleValues.daysOfWeek, scheduleValues.seasonStart, scheduleValues.seasonEnd))
    const paymentError = validateCoursePaymentSchedule(scheduleValues.payment_schedule, estimate.amount)
    if (paymentError) { setError(paymentError); return }

    setSubmitting(true)
    try {
      await updateInstructorCourseWithSchedule(courseId, {
        name,
        course_type_id: scheduleValues.course_type_id ?? null,
        timezone: scheduleValues.timezone,
        max_capacity: scheduleValues.maxCapacity,
        location: scheduleValues.location || null,
        price: numericPrice,
        currency: 'USD',
        payment_terms_notes: paymentTermsNotes,
        payment_schedule: scheduleValues.payment_schedule ? { ...scheduleValues.payment_schedule, totalAmount: estimate.amount, estimatedSessionCount: estimate.sessionCount } : null,
        schedule,
      })
      setSavedMessage('Schedule and pricing saved.')
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <RoleFlowLayout
      title="Edit course"
      subtitle="Name, schedule, location, enrollment, and payment"
      onBack={onBack}
      backLabel="Back to course"
      variant="flow"
      wide
      wideContent
    >
      {loading ? (
        <p className="text-body-md text-on-surface-variant">Loading course…</p>
      ) : !scheduleValues ? (
        <div className="flex flex-col items-start gap-3">
          <AlertMessage>{error ?? 'Could not load course.'}</AlertMessage>
          <Button type="button" variant="secondary" onClick={() => setLoadAttempt((value) => value + 1)}>Retry</Button>
        </div>
      ) : (
        <div className="flex flex-col gap-5 pb-10">
          <form className="flex flex-col gap-3" onSubmit={(event) => void handleSubmit(event)}>
            <CourseScheduleFormFields
              showName
              name={name}
              onNameChange={setName}
              values={scheduleValues}
              onChange={(patch) =>
                setScheduleValues((current) => (current ? { ...current, ...patch } : current))
              }
              price={price}
              onPriceChange={setPrice}
              payment_terms_notes={paymentTermsNotes ?? ''}
              onPaymentTermsChange={(value) => setPaymentTermsNotes(value || null)}
              locations={locations}
              locationsLoading={locationsLoading}
              locationsError={locationsError}
              onAddLocation={addLocation}
              courseTypes={courseTypes}
              courseTypesLoading={courseTypesLoading}
              courseTypesError={courseTypesError}
              onManageCourseTypes={manageCourseTypes}
              compact
            />

            {error ? <p className="text-body-sm text-error">{error}</p> : null}
            {savedMessage ? <p className="text-body-sm text-secondary">{savedMessage}</p> : null}

            <Button type="submit" fullWidth className="h-12 rounded-2xl" disabled={submitting}>
              {submitting ? 'Saving…' : 'Save changes'}
              <MaterialIcon name="check" size={18} />
            </Button>
          </form>

          <button
            type="button"
            onClick={() => navigate(instructorCourseDetailPath(courseId, { tab: 'schedule', from: 'courses' }))}
            className="interactive-card flex w-full items-center gap-3 rounded-2xl border border-emerald-400 bg-emerald-50 p-5 text-left shadow-sm hover:bg-emerald-50"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-white text-sky-700">
              <MaterialIcon name="view_timeline" size={22} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-sky-700">Sessions</span>
              <span className="block text-sm text-sky-700">
                Place students into session times and share each session time's QR code.
              </span>
            </span>
            <MaterialIcon name="chevron_right" size={22} className="shrink-0 text-sky-700" />
          </button>
        </div>
      )}
    </RoleFlowLayout>
  )
}
