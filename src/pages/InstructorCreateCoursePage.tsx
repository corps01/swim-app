import { useRef, useState, type FormEvent } from 'react'
import { getDeviceTimeZone } from '../lib/timeZone/device'
import { RoleFlowLayout } from '../components/layout/RoleFlowLayout'
import {
  CourseScheduleFormFields,
  scheduleInputFromFormValues,
  type CourseScheduleFormValues,
} from '../components/instructor/CourseScheduleFormFields'
import { useAuth } from '../hooks/useAuth'
import { createInstructorCourse } from '../lib/api/courses'
import { validateCourseSchedule } from '../lib/courseSchedule'
import type { SwimCourse } from '../types/course'
import { formatAppError } from '../lib/errors'
import { Button, MaterialIcon } from '../components/ui'
import { useBranding } from '../contexts/BrandingContext'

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
        timezone: scheduleValues.timezone.trim(),
        max_capacity: scheduleValues.maxCapacity,
        price: scheduleValues.price,
        currency: scheduleValues.currency,
        payment_terms_notes: scheduleValues.payment_terms_notes,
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
          onPriceChange={(value) => setScheduleValues(v => ({ ...v, price: value ? Number(value) : null }))}
          currency={scheduleValues.currency}
          onCurrencyChange={(currency) => setScheduleValues(v => ({ ...v, currency }))}
          payment_terms_notes={scheduleValues.payment_terms_notes}
          onPaymentTermsChange={(payment_terms_notes) => setScheduleValues(v => ({ ...v, payment_terms_notes }))}
          showName
          name={name}
          onNameChange={setName}
          values={scheduleValues}
          onChange={(patch) => setScheduleValues((current) => ({ ...current, ...patch }))}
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
