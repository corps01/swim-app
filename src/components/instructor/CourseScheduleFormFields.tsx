import type { ReactNode } from 'react'
import {
  ISO_WEEKDAYS,
  SLOT_INTERVAL_OPTIONS,
  buildCourseSlots,
  courseSlotCount,
  formatTimeRange12h,
  parseSlotInterval,
  validateCourseCapacity,
  type NewCourseScheduleInput,
} from '../../lib/courseSchedule'
import { Field, Input, MaterialIcon } from '../ui'
import { cn } from '../../lib/cn'

function FormSection({ id, icon, title, description, children }: { id: string; icon: string; title: string; description: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-xs md:p-6" aria-labelledby={id}>
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary-fixed/60 text-primary">
          <MaterialIcon name={icon} size={22} />
        </span>
        <div className="min-w-0">
          <h2 id={id} className="text-lg font-semibold text-on-surface">{title}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-on-surface-variant">{description}</p>
        </div>
      </div>
      <div className="mt-5 flex flex-col gap-4">{children}</div>
    </section>
  )
}

function currencySymbol(currency?: string) {
  if (currency === 'EUR') return '€'
  if (currency === 'GBP') return '£'
  return '$'
}

export interface CourseScheduleFormValues {
  timezone: string
  maxCapacity?: number | null
  location: string
  laneDetail: string
  daysOfWeek: number[]
  capacityByDay?: Record<number, number>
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

  const scheduleInput = scheduleInputFromFormValues(values)
  const availableSlotCount = courseSlotCount(scheduleInput)
  const capacityError = validateCourseCapacity(scheduleInput, values.maxCapacity)
  const generatedSlots = buildCourseSlots(values.startTime, values.endTime, values.slotIntervalMinutes)
  const leftover =
    generatedSlots.length > 0
      ? generatedSlots[generatedSlots.length - 1].end < values.endTime
      : false
  const slotPreview =
    values.slotIntervalMinutes && values.startTime && values.endTime ? (
      <p className="text-body-sm text-on-surface-variant">
        {generatedSlots.length > 0
          ? `${generatedSlots.length} full Session times of ${values.slotIntervalMinutes} minutes (${formatTimeRange12h(generatedSlots[0].start, generatedSlots[generatedSlots.length - 1].end)}). Capacity is set separately for each weekly day below.`
          : 'Session length must fit inside the scheduled session.'}
        {leftover ? ` Unused remainder: ${generatedSlots[generatedSlots.length - 1].end}–${values.endTime}. This is buffer time, not a planned break or a partial Session.` : ''}
      </p>
    ) : null

  return (
    <>
      {showName && onNameChange ? (
        <FormSection id="course-details-heading" icon="school" title="Course details" description="Give families a clear name they’ll recognize when they enroll.">
          <Input
            label="Course name"
            value={name}
            onChange={(event) => onNameChange(event.target.value)}
            placeholder="e.g. Tuesday Level 2"
            required
            autoFocus
          />
        </FormSection>
      ) : null}

      <FormSection id="course-schedule-heading" icon="calendar_month" title="Schedule" description="Set the weekly days, session times, length, and season dates.">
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
                    'min-h-11 min-w-[3rem] rounded-lg border px-3 py-2 text-label-sm font-semibold transition-colors',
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
              className="h-12 w-full rounded-lg border border-slate-300 bg-surface-container-lowest px-4 text-body-md text-on-surface"
            />
          </Field>
          <Field id="session-end" label="Session end" hint="Required">
            <input
              id="session-end"
              type="time"
              required
              value={values.endTime}
              onChange={(event) => onChange({ endTime: event.target.value })}
              className="h-12 w-full rounded-lg border border-slate-300 bg-surface-container-lowest px-4 text-body-md text-on-surface"
            />
          </Field>
        </div>

        <Field
          id="slot-interval"
          label="Session length"
          hint="Choose a whole-session course or assign individual student times after enrollment"
        >
          <select
            id="slot-interval"
            value={values.slotIntervalMinutes ?? ''}
            onChange={(event) =>
              onChange({
                slotIntervalMinutes: parseSlotInterval(event.target.value ? Number(event.target.value) : null),
              })
            }
            className="h-12 w-full rounded-lg border border-slate-300 bg-surface-container-lowest px-4 text-body-md text-on-surface"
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
        {values.slotIntervalMinutes && values.daysOfWeek.length > 0 ? <div className="rounded-xl border border-slate-200 bg-white p-4"><h3 className="font-semibold text-slate-900">Capacity per Session</h3><p className="mt-1 text-sm text-slate-600">1 = one-on-one. Use a larger number for group Sessions. Each day shares the availability window and duration above.</p><div className="mt-3 grid gap-3 sm:grid-cols-2">{values.daysOfWeek.map(day => <Input key={day} label={`${ISO_WEEKDAYS.find(d => d.value === day)?.label} maximum per Session`} type="number" min="1" max="100" step="1" required value={values.capacityByDay?.[day] ?? 1} onChange={e => onChange({ capacityByDay: { ...values.capacityByDay, [day]: Number(e.target.value) } })} />)}</div></div> : null}

        <div className="grid grid-cols-2 gap-3">
          <Field id="season-start" label="Season start (optional)">
            <input
              id="season-start"
              type="date"
              value={values.seasonStart}
              onChange={(event) => onChange({ seasonStart: event.target.value })}
              className="h-12 w-full rounded-lg border border-slate-300 bg-surface-container-lowest px-4 text-body-md text-on-surface"
            />
          </Field>
          <Field id="season-end" label="Season end (optional)">
            <input
              id="season-end"
              type="date"
              value={values.seasonEnd}
              onChange={(event) => onChange({ seasonEnd: event.target.value })}
              className="h-12 w-full rounded-lg border border-slate-300 bg-surface-container-lowest px-4 text-body-md text-on-surface"
            />
          </Field>
        </div>
      </FormSection>

      <FormSection id="course-location-heading" icon="location_on" title="Location" description="Tell families where the sessions take place.">
        <div className="grid gap-4 md:grid-cols-2">
          <Input label="Location / facility" value={values.location} onChange={(event) => onChange({ location: event.target.value })} placeholder="e.g. Main studio" />
          <Input label="Room or area (optional)" value={values.laneDetail} onChange={(event) => onChange({ laneDetail: event.target.value })} placeholder="e.g. Room 3" />
        </div>
        <Input label="Location timezone (IANA)" value={values.timezone} onChange={(event) => onChange({ timezone: event.target.value })} placeholder="Area/City" hint="Required" required />
        <p className="flex items-start gap-2 rounded-2xl bg-surface-container-low px-4 py-3 text-sm leading-relaxed text-on-surface-variant"><MaterialIcon name="schedule" size={18} className="mt-0.5 shrink-0 text-primary" />Session times use this location timezone, including daylight-saving changes.</p>
      </FormSection>

      <FormSection id="course-enrollment-heading" icon="groups" title="Enrollment" description="Set the number of students this course can accept.">
        <Input
          label="Maximum students (optional)"
          hint={availableSlotCount != null && availableSlotCount > 0 ? `${availableSlotCount} full Session times × per-Session capacity` : undefined}
          error={capacityError ?? undefined}
          type="number"
          min="1"
          step="1"
          value={values.maxCapacity ?? ''}
          onChange={(event) => onChange({ maxCapacity: event.target.value ? Number(event.target.value) : null })}
        />
        <p className="flex items-start gap-2 rounded-2xl bg-surface-container-low px-4 py-3 text-sm leading-relaxed text-on-surface-variant"><MaterialIcon name="info" size={18} className="mt-0.5 shrink-0 text-primary" />Course maximum enrollment is separate from per-Session capacity. It cannot exceed the available places on any selected weekly day.</p>
      </FormSection>

      <FormSection id="course-payment-heading" icon="payments" title="Course payment" description="Set what families are charged for each scheduled session. Payment Center reads this course pricing.">
        <div className="rounded-2xl border border-primary/20 bg-primary-fixed/25 p-4 md:p-5">
          <div className="grid gap-4 md:grid-cols-[1.25fr_0.75fr]">
            <Field id="price" label="Price per session" hint={price?.trim() ? 'Saved course price' : 'Not set yet'}>
              <div className="relative flex items-center">
                <span className="pointer-events-none absolute left-4 text-lg font-semibold text-primary">{currencySymbol(currency || 'USD')}</span>
                <input id="price" type="number" min="0" step="0.01" inputMode="decimal" value={price ?? ''} onChange={(event) => onPriceChange?.(event.target.value)} placeholder="15.99" className="h-14 w-full rounded-2xl border border-primary/30 bg-surface-container-lowest px-4 pl-10 text-lg font-semibold text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20" />
                <span className="pointer-events-none absolute right-4 text-sm font-medium text-on-surface-variant">/ session</span>
              </div>
            </Field>
            <Field id="currency" label="Currency" hint="Required">
              <select id="currency" value={currency || 'USD'} onChange={(event) => onCurrencyChange?.(event.target.value)} className="h-14 w-full rounded-2xl border border-primary/30 bg-surface-container-lowest px-4 text-body-md font-semibold text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/20">
                <option value="USD">USD · US Dollar</option>
                <option value="EUR">EUR · Euro</option>
                <option value="GBP">GBP · Pound Sterling</option>
              </select>
            </Field>
          </div>
          <div className="mt-4 flex items-start gap-3 rounded-2xl bg-surface-container-lowest/80 px-4 py-3 text-sm leading-relaxed text-on-surface-variant" role="status">
            <MaterialIcon name="receipt_long" size={19} className="mt-0.5 shrink-0 text-primary" />
            <p>{price?.trim() ? `Families will see ${currencySymbol(currency || 'USD')}${price} per scheduled session in Payment Center.` : 'Add a price to show families what they will be charged for each scheduled session.'}</p>
          </div>
        </div>

        <Field id="payment-terms" label="Payment terms notes (optional)" hint="Shown to families">
          <input id="payment-terms" type="text" value={payment_terms_notes || ''} onChange={(event) => onPaymentTermsChange?.(event.target.value)} placeholder="e.g. 50% deposit required" className="h-12 w-full rounded-lg border border-slate-300 bg-surface-container-lowest px-4 text-body-md text-on-surface" />
        </Field>
      </FormSection>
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
    capacityByDay: schedule.capacityByDay,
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
    capacityByDay: values.capacityByDay,
    startTime: values.startTime,
    endTime: values.endTime,
    locationDetail: values.laneDetail || null,
    seasonStart: values.seasonStart || null,
    seasonEnd: values.seasonEnd || null,
    slotIntervalMinutes: parseSlotInterval(values.slotIntervalMinutes),
  }
}
