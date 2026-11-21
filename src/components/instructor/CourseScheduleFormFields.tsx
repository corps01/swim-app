import {
  ISO_WEEKDAYS,
  SLOT_INTERVAL_OPTIONS,
  buildCourseSlots,
  formatTimeRange12h,
  parseSlotInterval,
  type NewCourseScheduleInput,
} from '../../lib/courseSchedule'
import { Field, Input } from '../ui'
import { cn } from '../../lib/cn'

export interface CourseScheduleFormValues {
  timezone: string
  maxCapacity?: number | null
  location: string
  laneDetail: string
  daysOfWeek: number[]
  startTime: string
  endTime: string
  seasonStart: string
  seasonEnd: string
  slotIntervalMinutes: number | null
  price?: number | null
  currency?: string
  payment_terms_notes?: string
}

interface CourseScheduleFormFieldsProps {
  values: CourseScheduleFormValues
  onChange: (patch: Partial<CourseScheduleFormValues>) => void
  showName?: boolean
  name?: string
  onNameChange?: (name: string) => void
  price?: string
  onPriceChange?: (price: string) => void
  currency?: string
  onCurrencyChange?: (currency: string) => void
  payment_terms_notes?: string
  onPaymentTermsChange?: (notes: string) => void
}

export function CourseScheduleFormFields({
  values,
  onChange,
  showName = false,
  name = '',
  onNameChange,
  price,
  onPriceChange,
  currency,
  onCurrencyChange,
  payment_terms_notes,
  onPaymentTermsChange,
}: CourseScheduleFormFieldsProps) {
  function toggleDay(day: number) {
    const next = values.daysOfWeek.includes(day)
      ? values.daysOfWeek.filter((d) => d !== day)
      : [...values.daysOfWeek, day].sort((a, b) => a - b)
    onChange({ daysOfWeek: next })
  }

  const generatedSlots = buildCourseSlots(values.startTime, values.endTime, values.slotIntervalMinutes)
  const leftover =
    generatedSlots.length > 0
      ? generatedSlots[generatedSlots.length - 1].end < values.endTime
      : false
  const slotPreview =
    values.slotIntervalMinutes && values.startTime && values.endTime ? (
      <p className="text-body-sm text-on-surface-variant">
        {generatedSlots.length > 0
          ? `${generatedSlots.length} sessions of ${values.slotIntervalMinutes} minutes (${formatTimeRange12h(generatedSlots[0].start, generatedSlots[generatedSlots.length - 1].end)}). Assign one child per session time after parents enroll.`
          : 'Session length must fit inside the scheduled session.'}
        {leftover ? ' Remaining minutes at the end of the block stay unused.' : ''}
      </p>
    ) : null

  return (
    <>
      {showName && onNameChange ? (
        <Input
          label="Course name"
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
          placeholder="e.g. Tuesday Level 2"
          required
          autoFocus
        />
      ) : null}

      <Input
        label="Pool / facility"
        value={values.location}
        onChange={(event) => onChange({ location: event.target.value })}
        placeholder="e.g. Pool A"
      />
      <Input label="Maximum swimmers (optional)" type="number" min="1" step="1"
        value={values.maxCapacity ?? ''}
        onChange={(event) => onChange({ maxCapacity: event.target.value ? Number(event.target.value) : null })} />
      <Input label="Pool timezone (IANA)" value={values.timezone}
        onChange={(event) => onChange({ timezone: event.target.value })}
        placeholder="Area/City" required />
      <p className="text-sm text-slate-600">Session times use this pool timezone, including daylight-saving changes.</p>
      <Field id="price" label="Price per session">
        <input
          id="price"
          type="number"
          min="0"
          step="0.01"
          value={price ? price.toString() : ''}
          onChange={(event) => onPriceChange?.(event.target.value)}
          placeholder="e.g. 15.99"
          className="h-12 w-full rounded-2xl border border-outline-variant/50 bg-surface-container-lowest px-4 text-body-md text-on-surface"
        />
      </Field>

      <Field id="currency" label="Currency">
        <select
          id="currency"
          value={currency || 'USD'}
          onChange={(event) => onCurrencyChange?.(event.target.value)}
          className="h-12 w-full rounded-2xl border border-outline-variant/50 bg-surface-container-lowest px-4 text-body-md text-on-surface"
        >
          <option value="USD">USD</option>
          <option value="EUR">EUR</option>
          <option value="GBP">GBP</option>
        </select>
      </Field>

      <Field id="payment-terms" label="Payment terms notes (optional)">
        <input
          id="payment-terms"
          type="text"
          value={payment_terms_notes || ''}
          onChange={(event) => onPaymentTermsChange?.(event.target.value)}
          placeholder="e.g. 50% deposit required"
          className="h-12 w-full rounded-2xl border border-outline-variant/50 bg-surface-container-lowest px-4 text-body-md text-on-surface"
        />
      </Field>

      <Input
        label="Lane or area (optional)"
        value={values.laneDetail}
        onChange={(event) => onChange({ laneDetail: event.target.value })}
        placeholder="e.g. Lane 3"
      />

      <Field id="course-days" label="Meets on" hint="Required">
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby="course-days">
          {ISO_WEEKDAYS.map((day) => {
            const selected = values.daysOfWeek.includes(day.value)
            return (
              <button
                key={day.value}
                type="button"
                onClick={() => toggleDay(day.value)}
                className={cn(
                  'min-w-[3rem] rounded-full border px-3 py-2 text-label-sm font-semibold transition-colors',
                  selected
                    ? 'border-primary bg-primary-fixed/50 text-primary'
                    : 'border-outline-variant/50 bg-surface-container-lowest text-on-surface-variant',
                )}
                aria-pressed={selected}
              >
                {day.short}
              </button>
            )
          })}
        </div>
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field id="session-start" label="Session start" hint="Required">
          <input
            id="session-start"
            type="time"
            required
            value={values.startTime}
            onChange={(event) => onChange({ startTime: event.target.value })}
            className="h-12 w-full rounded-2xl border border-outline-variant/50 bg-surface-container-lowest px-4 text-body-md text-on-surface"
          />
        </Field>
        <Field id="session-end" label="Session end" hint="Required">
          <input
            id="session-end"
            type="time"
            required
            value={values.endTime}
            onChange={(event) => onChange({ endTime: event.target.value })}
            className="h-12 w-full rounded-2xl border border-outline-variant/50 bg-surface-container-lowest px-4 text-body-md text-on-surface"
          />
        </Field>
      </div>

      <Field
        id="slot-interval"
        label="Session length"
        hint="Choose a whole-session course or assign individual swimmer times after enrollment"
      >
        <select
          id="slot-interval"
          value={values.slotIntervalMinutes ?? ''}
          onChange={(event) =>
            onChange({
              slotIntervalMinutes: parseSlotInterval(event.target.value ? Number(event.target.value) : null),
            })
          }
          className="h-12 w-full rounded-2xl border border-outline-variant/50 bg-surface-container-lowest px-4 text-body-md text-on-surface"
        >
          <option value="">Whole session (no per-child times)</option>
          {SLOT_INTERVAL_OPTIONS.map((minutes) => (
            <option key={minutes} value={minutes}>
              {minutes} minutes
            </option>
          ))}
        </select>
      </Field>
      {slotPreview}

      <div className="grid grid-cols-2 gap-3">
        <Field id="season-start" label="Season start (optional)">
          <input
            id="season-start"
            type="date"
            value={values.seasonStart}
            onChange={(event) => onChange({ seasonStart: event.target.value })}
            className="h-12 w-full rounded-2xl border border-outline-variant/50 bg-surface-container-lowest px-4 text-body-md text-on-surface"
          />
        </Field>
        <Field id="season-end" label="Season end (optional)">
          <input
            id="season-end"
            type="date"
            value={values.seasonEnd}
            onChange={(event) => onChange({ seasonEnd: event.target.value })}
            className="h-12 w-full rounded-2xl border border-outline-variant/50 bg-surface-container-lowest px-4 text-body-md text-on-surface"
          />
        </Field>
      </div>
    </>
  )
}

export function scheduleFormValuesFromInput(
  schedule: NewCourseScheduleInput,
  location: string,
  timezone: string,
): CourseScheduleFormValues {
  return {
    timezone,
    location,
    laneDetail: schedule.locationDetail ?? '',
    daysOfWeek: schedule.daysOfWeek,
    startTime: schedule.startTime,
    endTime: schedule.endTime,
    seasonStart: schedule.seasonStart ?? '',
    seasonEnd: schedule.seasonEnd ?? '',
    slotIntervalMinutes: schedule.slotIntervalMinutes ?? null,
  }
}

export function scheduleInputFromFormValues(values: CourseScheduleFormValues): NewCourseScheduleInput {
  return {
    daysOfWeek: values.daysOfWeek,
    startTime: values.startTime,
    endTime: values.endTime,
    locationDetail: values.laneDetail || null,
    seasonStart: values.seasonStart || null,
    seasonEnd: values.seasonEnd || null,
    slotIntervalMinutes: parseSlotInterval(values.slotIntervalMinutes),
  }
}
