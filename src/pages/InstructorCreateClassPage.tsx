import { useState, type FormEvent } from 'react'
import { getDeviceTimeZone } from '../lib/timeZone/device'
import { RoleFlowLayout } from '../components/layout/RoleFlowLayout'
import {
  ClassScheduleFormFields,
  scheduleInputFromFormValues,
  type ClassScheduleFormValues,
} from '../components/instructor/ClassScheduleFormFields'
import { useAuth } from '../hooks/useAuth'
import { createInstructorClass } from '../lib/api/classes'
import { validateClassSchedule } from '../lib/classSchedule'
import type { SwimClass } from '../types/class'
import { formatAppError } from '../lib/errors'
import { Button, MaterialIcon } from '../components/ui'

interface InstructorCreateClassPageProps {
  onBack: () => void
  onCreated: (classRow: SwimClass) => void
}

const initialScheduleValues = (): ClassScheduleFormValues => ({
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

export function InstructorCreateClassPage({ onBack, onCreated }: InstructorCreateClassPageProps) {
  const { user } = useAuth()
  const instructorId = user?.id

  const [name, setName] = useState('')
  const [scheduleValues, setScheduleValues] = useState(initialScheduleValues)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)

    if (!instructorId) return
    if (!name.trim()) {
      setError('Class name is required.')
      return
    }

    const schedule = scheduleInputFromFormValues(scheduleValues)
    const scheduleError = validateClassSchedule(schedule)
    if (scheduleError) {
      setError(scheduleError)
      return
    }

    setSubmitting(true)
    try {
      const created = await createInstructorClass(instructorId, {
        name,
        timezone: scheduleValues.timezone,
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
      setSubmitting(false)
    }
  }

  return (
    <RoleFlowLayout
      title="New class"
      subtitle="Name, pool, weekly times, and lesson slots"
      onBack={onBack}
      variant="flow"
    >
      <form className="flex flex-col gap-4 pb-8" onSubmit={(event) => void handleSubmit(event)}>
        <p className="text-body-sm text-on-surface-variant">
          SplashPass generates a unique 6-character class code.{' '}
          <strong className="font-semibold text-on-surface">Weekly session days and times are required</strong>{' '}
          so this class appears on your <strong className="font-semibold text-on-surface">Today</strong> agenda.
        </p>

        <ClassScheduleFormFields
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

        {error ? <p className="text-body-sm text-error">{error}</p> : null}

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
          {submitting ? 'Creating…' : 'Create class & share'}
          <MaterialIcon name="check" size={18} />
        </Button>
      </form>
    </RoleFlowLayout>
  )
}
