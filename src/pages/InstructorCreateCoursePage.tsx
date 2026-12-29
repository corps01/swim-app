import { scheduleInputFromFormValues } from '../components/instructor/courseScheduleForm'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { getDeviceTimeZone } from '../lib/timeZone/device'
import { RoleFlowLayout } from '../components/layout/RoleFlowLayout'
import {
  CourseScheduleFormFields,
  type CourseScheduleFormValues,
} from '../components/instructor/CourseScheduleFormFields'
import { DiscardChangesPrompt } from '../components/instructor/DiscardChangesPrompt'
import { useUnsavedWarning } from '../components/instructor/useUnsavedWarning'
import { useAuth } from '../hooks/useAuth'
import { createInstructorCourse } from '../lib/api/courses'
import { courseMeetingDayCount, validateCourseSchedule } from '../lib/courseSchedule'
import { estimateCourseTotal, validateCoursePaymentSchedule } from '../lib/coursePaymentSchedule'
import type { CourseType, SwimCourse } from '../types/course'
import { Button, MaterialIcon } from '../components/ui'
import { useBranding } from '../contexts/BrandingContext'
import { useAppPath } from '../hooks/useAppPath'
import { INSTRUCTOR_CREATE_COURSE_PATH, instructorCourseTypesPath, instructorLocationsPath } from '../lib/appNavigation'
import { fetchInstructorLocations, type InstructorLocation } from '../lib/api/instructorLocations'
import { fetchCourseTypes } from '../lib/api/courseTypes'
import { formatAppError } from '../lib/errors'

interface InstructorCreateCoursePageProps {
  onBack: () => void
  onCreated: (courseRow: SwimCourse) => void
}

const initialScheduleValues = (): CourseScheduleFormValues => ({
  timezone: getDeviceTimeZone(),
  location: '',
  laneDetail: '',
  daysOfWeek: [],
  startTime: '16:00',
  endTime: '16:45',
  seasonStart: '',
  seasonEnd: '',
  slotIntervalMinutes: 10,
  price: '',
  payment_schedule: { kind: 'percent', totalAmount: 0, estimatedSessionCount: 1, stages: [{ name: 'Payment 1', value: 100, dueRule: 'enrollment', daysBefore: 0 }] },
})

export function InstructorCreateCoursePage({ onBack, onCreated }: InstructorCreateCoursePageProps) {
  const { user } = useAuth()
  const { branding } = useBranding()
  const instructorId = user?.id

  const submitLock = useRef(false)
  const [draft] = useState(() => {
    const state = window.history.state as { splashpass?: boolean; depth?: number; courseDraft?: { kind?: string; name?: string; scheduleValues?: CourseScheduleFormValues; selectedLocationId?: string; selectedCourseTypeId?: string } } | null
    return state?.splashpass && state.courseDraft?.kind === 'create' ? state.courseDraft : undefined
  })
  const [name, setName] = useState(draft?.name ?? '')
  const [scheduleValues, setScheduleValues] = useState(() => draft?.scheduleValues ?? initialScheduleValues())
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [locations, setLocations] = useState<InstructorLocation[]>([])
  const [locationsError, setLocationsError] = useState<string | null>(null)
  const [locationsLoading, setLocationsLoading] = useState(Boolean(instructorId))
  const [courseTypes, setCourseTypes] = useState<CourseType[]>([])
  const [courseTypesLoading, setCourseTypesLoading] = useState(Boolean(instructorId))
  const [courseTypesError, setCourseTypesError] = useState<string | null>(null)
  const { navigate } = useAppPath()
  const [startingValues] = useState(() => JSON.stringify(initialScheduleValues()))
  const [pendingNavigation, setPendingNavigation] = useState<(() => void) | null>(null)
  const dirty = Boolean(name.trim()) || JSON.stringify(scheduleValues) !== startingValues
  useUnsavedWarning(dirty)
  function confirmNavigation(proceed: () => void) {
    if (dirty) setPendingNavigation(() => proceed)
    else proceed()
  }

  /** Keep the draft on this history entry too, so browser Back from a setup page restores it. */
  function leaveForSetup(path: string) {
    const courseDraft = { kind: 'create', name, scheduleValues }
    window.history.replaceState({ ...(window.history.state ?? {}), splashpass: true, courseDraft }, '', window.location.href)
    navigate(path)
    window.history.replaceState({ ...(window.history.state ?? {}), courseDraft }, '', window.location.href)
  }

  useEffect(() => {
    if (!instructorId) return
    let cancelled = false
    void fetchInstructorLocations(instructorId).then(rows => {
        if (cancelled) return
        setLocations(rows)
        setLocationsError(null)
        const selected = rows.find(location => location.id === draft?.selectedLocationId)
        if (selected) setScheduleValues(current => current ? { ...current, location: selected.name } : current)
      }).catch(err => { if (!cancelled) setLocationsError(formatAppError(err)) }).finally(() => { if (!cancelled) setLocationsLoading(false) })
    return () => { cancelled = true }
  }, [instructorId, draft])

  useEffect(() => {
    if (!instructorId) return
    let cancelled = false
    void fetchCourseTypes(instructorId).then(rows => {
        if (cancelled) return
        setCourseTypes(rows)
        setCourseTypesError(null)
        const selected = rows.find(type => type.id === draft?.selectedCourseTypeId)
        if (selected) setScheduleValues(current => current ? { ...current, course_type_id: selected.id, ...(selected.duration_minutes ? { slotIntervalMinutes: selected.duration_minutes } : {}) } : current)
      }).catch(err => { if (!cancelled) setCourseTypesError(formatAppError(err)) }).finally(() => { if (!cancelled) setCourseTypesLoading(false) })
    return () => { cancelled = true }
  }, [instructorId, draft])

  useEffect(() => {
    if (!draft) return
    const state = window.history.state
    if (state?.courseDraft) window.history.replaceState({ splashpass: true, depth: state.depth }, '', window.location.href)
  }, [draft])

  function addLocation() {
    const returnTo = `${INSTRUCTOR_CREATE_COURSE_PATH}${window.location.search}`
    leaveForSetup(instructorLocationsPath(returnTo))
  }

  function manageCourseTypes() {
    const returnTo = `${INSTRUCTOR_CREATE_COURSE_PATH}${window.location.search}`
    leaveForSetup(instructorCourseTypesPath(returnTo))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (submitLock.current) return
    setError(null)

    if (!instructorId) return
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
    const price = scheduleValues.price == null || scheduleValues.price === '' ? null : Number(scheduleValues.price)
    if (price != null && (!Number.isFinite(price) || price < 0 || Math.abs(price * 100 - Math.round(price * 100)) > 0.000001)) {
      setError('Enter a nonnegative price with up to two decimal places.')
      return
    }
    const estimate = estimateCourseTotal(price, courseMeetingDayCount(scheduleValues.daysOfWeek, scheduleValues.seasonStart, scheduleValues.seasonEnd))
    const paymentError = validateCoursePaymentSchedule(scheduleValues.payment_schedule, estimate.amount)
    if (paymentError) { setError(paymentError); return }

    try {
      new Intl.DateTimeFormat(undefined, { timeZone: scheduleValues.timezone.trim() }).format()
    } catch {
      setError('Enter a valid location timezone, such as the Area/City shown by your location.')
      return
    }
    submitLock.current = true
    setSubmitting(true)
    try {
      const created = await createInstructorCourse(instructorId, {
        name,
        course_type_id: scheduleValues.course_type_id ?? null,
        timezone: scheduleValues.timezone.trim(),
        max_capacity: scheduleValues.maxCapacity,
        price,
        currency: 'USD',
        payment_terms_notes: scheduleValues.payment_terms_notes,
        payment_schedule: scheduleValues.payment_schedule ? { ...scheduleValues.payment_schedule, totalAmount: estimate.amount, estimatedSessionCount: estimate.sessionCount } : null,
        location: scheduleValues.location || null,
        schedule,
      })
      onCreated(created)
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      submitLock.current = false
      setSubmitting(false)
    }
  }

  return (
    <RoleFlowLayout
      title="New course"
      subtitle="Name, location, weekly times, and sessions"
      onBack={() => confirmNavigation(onBack)}
      confirmNavigation={confirmNavigation}
      variant="flow"
    >
      <form className="flex flex-col gap-4 pb-8" onSubmit={(event) => void handleSubmit(event)}>
        {pendingNavigation ? <DiscardChangesPrompt description="This new course has not been created yet." onKeep={() => setPendingNavigation(null)} onDiscard={pendingNavigation} /> : null}
        <p className="text-body-sm text-on-surface-variant">
          {branding.businessName} generates a unique 6-character course code.{' '}
          <strong className="font-semibold text-on-surface">Weekly session days and times are required</strong>{' '}
          so this course appears on your <strong className="font-semibold text-on-surface">Today</strong> agenda.
        </p>

        <CourseScheduleFormFields
          price={scheduleValues.price?.toString()}
          onPriceChange={(value) => setScheduleValues(v => ({ ...v, price: value }))}
          payment_terms_notes={scheduleValues.payment_terms_notes}
          onPaymentTermsChange={(payment_terms_notes) => setScheduleValues(v => ({ ...v, payment_terms_notes }))}
          showName
          name={name}
          onNameChange={setName}
          values={scheduleValues}
          onChange={(patch) => setScheduleValues((current) => ({ ...current, ...patch }))}
          locations={locations}
          locationsLoading={locationsLoading}
          locationsError={locationsError}
          onAddLocation={addLocation}
          courseTypes={courseTypes}
          courseTypesLoading={courseTypesLoading}
          courseTypesError={courseTypesError}
          onManageCourseTypes={manageCourseTypes}
        />

        {error ? <p role="alert" className="text-body-sm text-error">{error}</p> : null}

        <Button
          type="submit"
          fullWidth
          className="mt-2 h-12 rounded-2xl"
          disabled={
            submitting ||
            scheduleValues.daysOfWeek.length === 0 ||
            !scheduleValues.startTime ||
            !scheduleValues.endTime
          }
        >
          {submitting ? 'Creating…' : 'Create course & share'}
          <MaterialIcon name="check" size={18} />
        </Button>
      </form>
    </RoleFlowLayout>
  )
}
