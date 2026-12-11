import { useEffect, useRef, useState, type FormEvent } from 'react'
import { getDeviceTimeZone } from '../lib/timeZone/device'
import { RoleFlowLayout } from '../components/layout/RoleFlowLayout'
import {
  CourseScheduleFormFields,
  scheduleInputFromFormValues,
  type CourseScheduleFormValues,
} from '../components/instructor/CourseScheduleFormFields'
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
  const [name, setName] = useState('')
  const [scheduleValues, setScheduleValues] = useState(initialScheduleValues)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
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
    const state = window.history.state as { splashpass?: boolean; depth?: number; courseDraft?: { kind?: string; name?: string; scheduleValues?: CourseScheduleFormValues; selectedLocationId?: string; selectedCourseTypeId?: string } } | null
    if (!state?.splashpass || state.courseDraft?.kind !== 'create') return
    if (state.courseDraft.name !== undefined) setName(state.courseDraft.name)
    if (state.courseDraft.scheduleValues) setScheduleValues(state.courseDraft.scheduleValues)
    const selectedLocationId = state.courseDraft.selectedLocationId
    if (selectedLocationId) void fetchInstructorLocations(instructorId ?? '').then(rows => {
      setLocations(rows)
      const selected = rows.find(location => location.id === selectedLocationId)
      if (selected) setScheduleValues(current => ({ ...current, location: selected.name }))
    }).catch(err => setLocationsError(formatAppError(err)))
    const selectedCourseTypeId = state.courseDraft.selectedCourseTypeId
    if (selectedCourseTypeId && instructorId) void fetchCourseTypes(instructorId).then(rows => {
      setCourseTypes(rows)
      const selected = rows.find(type => type.id === selectedCourseTypeId)
      if (selected) setScheduleValues(current => ({ ...current, course_type_id: selected.id, ...(selected.duration_minutes ? { slotIntervalMinutes: selected.duration_minutes } : {}) }))
    }).catch(err => setCourseTypesError(formatAppError(err)))
    window.history.replaceState({ splashpass: true, depth: state.depth }, '', window.location.href)
  }, [instructorId])

  function addLocation() {
    const returnTo = `${INSTRUCTOR_CREATE_COURSE_PATH}${window.location.search}`
    navigate(instructorLocationsPath(returnTo))
    window.history.replaceState({ ...(window.history.state ?? {}), courseDraft: { kind: 'create', name, scheduleValues } }, '', window.location.href)
  }

  function manageCourseTypes() {
    const returnTo = `${INSTRUCTOR_CREATE_COURSE_PATH}${window.location.search}`
    navigate(instructorCourseTypesPath(returnTo))
    window.history.replaceState({ ...(window.history.state ?? {}), courseDraft: { kind: 'create', name, scheduleValues } }, '', window.location.href)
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
    if (price != null && (!Number.isFinite(price) || price < 0 || Math.round(price * 100) !== price * 100)) {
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
      onBack={onBack}
      variant="flow"
    >
      <form className="flex flex-col gap-4 pb-8" onSubmit={(event) => void handleSubmit(event)}>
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
