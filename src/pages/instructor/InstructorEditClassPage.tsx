import { useEffect, useState, type FormEvent } from 'react'
import { RoleFlowLayout } from '../../components/layout/RoleFlowLayout'
import { useAppPath } from '../../hooks/useAppPath'
import { instructorClassDetailPath } from '../../lib/appNavigation'
import {
  ClassScheduleFormFields,
  scheduleFormValuesFromInput,
  scheduleInputFromFormValues,
  type ClassScheduleFormValues,
} from '../../components/instructor/ClassScheduleFormFields'
import { useAuth } from '../../hooks/useAuth'
import {
  fetchClassScheduleRules,
  scheduleInputFromRules,
} from '../../lib/api/classSchedule'
import { fetchInstructorClass, updateInstructorClassWithSchedule } from '../../lib/api/classes'
import { parseSlotInterval, validateClassSchedule } from '../../lib/classSchedule'
import { formatAppError } from '../../lib/errors'
import { AlertMessage, Button, MaterialIcon } from '../../components/ui'

interface InstructorEditClassPageProps {
  classId: string
  onBack: () => void
}

export function InstructorEditClassPage({ classId, onBack }: InstructorEditClassPageProps) {
  const { user } = useAuth()
  const instructorId = user?.id

  const [name, setName] = useState('')
  const [scheduleValues, setScheduleValues] = useState<ClassScheduleFormValues | null>(null)
  const [price, setPrice] = useState<number | null>(null)
  const [currency, setCurrency] = useState<string>('USD')
  const [paymentTermsNotes, setPaymentTermsNotes] = useState<string | null>(null)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedMessage, setSavedMessage] = useState<string | null>(null)
  const { navigate } = useAppPath()

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const classRow = await fetchInstructorClass(classId)
        if (!classRow || classRow.instructor_id !== instructorId) {
          throw new Error('Class not found.')
        }
        const rules = await fetchClassScheduleRules(classId)
        const schedule = scheduleInputFromRules(rules)
        if (cancelled) return

        setName(classRow.name)
        setPrice(classRow.price)
        setCurrency(classRow.currency || 'USD')
        setPaymentTermsNotes(classRow.payment_terms_notes || null)
        const interval = parseSlotInterval(classRow.slot_interval_minutes)
        if (schedule) {
          setScheduleValues(
            { ...scheduleFormValuesFromInput({ ...schedule, slotIntervalMinutes: interval }, classRow.location ?? '', classRow.timezone), maxCapacity: classRow.max_capacity }
          )
        } else {
          setScheduleValues({
            timezone: classRow.timezone,
            maxCapacity: classRow.max_capacity,
            location: classRow.location ?? '',
            laneDetail: '',
            daysOfWeek: [],
            startTime: '16:00',
            endTime: '16:45',
            seasonStart: '',
            seasonEnd: '',
            slotIntervalMinutes: interval,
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
  }, [classId, instructorId, loadAttempt])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setSavedMessage(null)

    if (!instructorId || !scheduleValues) return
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
      await updateInstructorClassWithSchedule(classId, {
        name,
        timezone: scheduleValues.timezone,
        max_capacity: scheduleValues.maxCapacity,
        location: scheduleValues.location || null,
        price,
        currency,
        payment_terms_notes: paymentTermsNotes,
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
      title="Schedule"
      subtitle="Class times, lesson slots, and pricing"
      onBack={onBack}
      backLabel="Back to class"
      variant="flow"
    >
      {loading ? (
        <p className="text-body-md text-on-surface-variant">Loading class…</p>
      ) : !scheduleValues ? (
        <div className="flex flex-col items-start gap-3">
          <AlertMessage>{error ?? 'Could not load class.'}</AlertMessage>
          <Button type="button" variant="secondary" onClick={() => setLoadAttempt((value) => value + 1)}>Retry</Button>
        </div>
      ) : (
        <div className="flex flex-col gap-8 pb-10">
          <form className="flex flex-col gap-4" onSubmit={(event) => void handleSubmit(event)}>
            <ClassScheduleFormFields
              showName
              name={name}
              onNameChange={setName}
              values={scheduleValues}
              onChange={(patch) =>
                setScheduleValues((current) => (current ? { ...current, ...patch } : current))
              }
              price={price?.toString()}
              onPriceChange={(value) => setPrice(value ? Number(value) : null)}
              currency={currency}
              onCurrencyChange={setCurrency}
              payment_terms_notes={paymentTermsNotes ?? ''}
              onPaymentTermsChange={(value) => setPaymentTermsNotes(value || null)}
            />

            {error ? <p className="text-body-sm text-error">{error}</p> : null}
            {savedMessage ? <p className="text-body-sm text-secondary">{savedMessage}</p> : null}

            <Button type="submit" fullWidth className="h-12 rounded-2xl" disabled={submitting}>
              {submitting ? 'Saving…' : 'Save schedule'}
              <MaterialIcon name="check" size={18} />
            </Button>
          </form>

          <button
            type="button"
            onClick={() => navigate(instructorClassDetailPath(classId, { tab: 'schedule', from: 'classes' }))}
            className="flex w-full items-center gap-3 rounded-2xl border border-emerald-400 bg-emerald-50 p-5 text-left shadow-sm hover:bg-emerald-50"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-white text-cyan-700">
              <MaterialIcon name="view_timeline" size={22} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-cyan-800">Time slots</span>
              <span className="block text-sm text-cyan-800">
                Place swimmers into lesson times and share each slot's QR code.
              </span>
            </span>
            <MaterialIcon name="chevron_right" size={22} className="shrink-0 text-cyan-700" />
          </button>
        </div>
      )}
    </RoleFlowLayout>
  )
}
