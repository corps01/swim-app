import { useStudentWords } from '../../contexts/useStudentWords'
import { scheduleInputFromFormValues } from './courseScheduleForm'
import { SkeletonRows } from '../ui/LoadingSkeleton'
import type { ReactNode } from 'react'
import {
  ISO_WEEKDAYS,
  SLOT_INTERVAL_OPTIONS,
  buildCourseSlots,
  courseMeetingDayCount,
  courseSlotCount,
  formatTimeRange12h,
  parseSlotInterval,
  validateCourseCapacity,
} from '../../lib/courseSchedule'
import { Field, Input, MaterialIcon } from '../ui'
import { cn } from '../../lib/cn'
import type { CoursePaymentSchedule } from '../../types/course'
import { courseInstallmentAmounts, estimateCourseTotal } from '../../lib/coursePaymentSchedule'
import { placeLabel } from '../../lib/directions'
import type { InstructorLocation } from '../../lib/api/instructorLocations'
import type { CourseType } from '../../types/course'
import { Button } from '../ui'
import { money } from '../../lib/billing'
import { DecimalValueInput } from '../payments/DecimalValueInput'

/** Every zone this browser knows, always including the saved one. */
function timeZoneOptions(current: string): string[] {
  const known = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : []
  return [...new Set([current, ...known])].filter(Boolean).sort()
}

function FormSection({ id, title, children, compact = false }: { id: string; title: string; children: ReactNode; compact?: boolean }) {
  return (
    <section className="flat-section scroll-mt-24" aria-labelledby={id}>
      <h2 id={id} className="text-lg font-semibold text-on-surface">{title}</h2>
      <div className={`${compact ? 'mt-3 gap-3' : 'mt-4 gap-4'} flex flex-col`}>{children}</div>
    </section>
  )
}

export interface CourseScheduleFormValues {
  timezone: string
  maxCapacity?: number | null
  location: string
  /** The saved location. Null when the course only has a written location. */
  locationId?: string | null
  laneDetail: string
  daysOfWeek: number[]
  capacityByDay?: Record<number, number>
  startTime: string
  endTime: string
  seasonStart: string
  seasonEnd: string
  slotIntervalMinutes: number | null
  price?: number | string | null
  payment_terms_notes?: string
  payment_schedule?: CoursePaymentSchedule | null
  course_type_id?: string | null
}

export type CourseScheduleFormSection = 'details' | 'schedule' | 'location' | 'enrollment' | 'payment'

interface CourseScheduleFormFieldsProps {
  values: CourseScheduleFormValues
  onChange: (patch: Partial<CourseScheduleFormValues>) => void
  showName?: boolean
  name?: string
  onNameChange?: (name: string) => void
  price?: string
  onPriceChange?: (price: string) => void
  payment_terms_notes?: string
  onPaymentTermsChange?: (notes: string) => void
  locations?: InstructorLocation[]
  locationsLoading?: boolean
  locationsError?: string | null
  onAddLocation?: () => void
  courseTypes?: CourseType[]
  courseTypesLoading?: boolean
  courseTypesError?: string | null
  onManageCourseTypes?: () => void
  compact?: boolean
  visibleSections?: CourseScheduleFormSection[]
}

export function CourseScheduleFormFields({
  values,
  onChange,
  showName = false,
  name = '',
  onNameChange,
  price,
  onPriceChange,
  payment_terms_notes,
  onPaymentTermsChange,
  locations = [],
  locationsLoading = false,
  locationsError = null,
  onAddLocation,
  courseTypes = [],
  courseTypesLoading = false,
  courseTypesError = null,
  onManageCourseTypes,
  compact = false,
  visibleSections,
}: CourseScheduleFormFieldsProps) {
  const words = useStudentWords()
  const showSection = (section: CourseScheduleFormSection) => !visibleSections || visibleSections.includes(section)
  function toggleDay(day: number) {
    const next = values.daysOfWeek.includes(day)
      ? values.daysOfWeek.filter((d) => d !== day)
      : [...values.daysOfWeek, day].sort((a, b) => a - b)
    onChange({ daysOfWeek: next })
  }

  const locationId = (values.locationId === undefined ? locations.find(location => location.name === values.location)
    : locations.find(location => location.id === values.locationId))?.id
  const scheduleInput = scheduleInputFromFormValues(values)
  const availableSlotCount = courseSlotCount(scheduleInput)
  const meetingDayCount = courseMeetingDayCount(values.daysOfWeek, values.seasonStart, values.seasonEnd)
  const totalSessionCount = meetingDayCount != null && availableSlotCount != null
    ? meetingDayCount * availableSlotCount
    : null
  const capacityError = validateCourseCapacity(scheduleInput, values.maxCapacity)
  const installmentCount = values.payment_schedule?.stages.length ?? 1
  const { amount: courseTotal, sessionCount } = estimateCourseTotal(price, meetingDayCount)
  const paymentSchedule = values.payment_schedule ?? {
    kind: 'percent' as const,
    totalAmount: courseTotal,
    estimatedSessionCount: sessionCount,
    stages: [{ name: 'Payment 1', value: 100, dueRule: 'enrollment' as const, daysBefore: 0 }],
  }
  const stageAmounts = courseInstallmentAmounts(paymentSchedule, courseTotal)
  const generatedSlots = buildCourseSlots(values.startTime, values.endTime, values.slotIntervalMinutes)
  const leftover =
    generatedSlots.length > 0
      ? generatedSlots[generatedSlots.length - 1].end < values.endTime
      : false
  const slotPreview =
    values.slotIntervalMinutes && values.startTime && values.endTime ? (
      <p className="text-body-sm text-on-surface-variant">
        {generatedSlots.length > 0
          ? `${generatedSlots.length} full Session times of ${values.slotIntervalMinutes} minutes (${formatTimeRange12h(generatedSlots[0].start, generatedSlots[generatedSlots.length - 1].end)}).`
          : 'Choose a Session length that fits between these times.'}
        {leftover ? ` Unused remainder: ${formatTimeRange12h(generatedSlots[generatedSlots.length - 1].end, values.endTime)}. This stays as buffer time.` : ''}
      </p>
    ) : null

  return (
    <>
      {showName && onNameChange && showSection('details') ? (
        <FormSection id="course-details-heading" title="Course details" compact={compact}>
          <Input
            label="Course name"
            value={name}
            onChange={(event) => onNameChange(event.target.value)}
            placeholder="e.g. Tuesday Level 2"
            required
            autoFocus
          />
          <Field id="course-type" label="Course type" hint="Optional">
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                id="course-type"
                value={values.course_type_id ?? ''}
                onChange={(event) => {
                  const selected = courseTypes.find((type) => type.id === event.target.value)
                  onChange({
                    course_type_id: selected?.id ?? null,
                    // An existing course may have students at its current times, so its length only changes on purpose.
                    ...(selected?.duration_minutes && !visibleSections ? { slotIntervalMinutes: selected.duration_minutes } : {}),
                  })
                }}
                disabled={courseTypesLoading || Boolean(courseTypesError)}
                className="h-12 min-w-0 flex-1 rounded-lg border border-slate-300 bg-surface-container-lowest px-4 text-body-md text-on-surface"
              >
                <option value="">No Course type</option>
                {courseTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
              </select>
              {onManageCourseTypes ? <Button type="button" variant="secondary" className="shrink-0" onClick={onManageCourseTypes}>Manage types</Button> : null}
            </div>
            {courseTypesLoading ? <SkeletonRows count={1} label="Loading Course types…" /> : null}
            {courseTypesError ? <p role="alert" className="text-xs text-error">{courseTypesError}</p> : null}
          </Field>
        </FormSection>
      ) : null}

      {showSection('schedule') ? <FormSection id="course-schedule-heading" title="Schedule" compact={compact}>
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
                      ? 'border-primary bg-primary text-on-primary'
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

        <div className="grid grid-cols-2 items-end gap-3">
          <Field id="session-start" label={values.slotIntervalMinutes ? 'First Session starts' : 'Session start'} hint="Required">
            <input
              id="session-start"
              type="time"
              required
              value={values.startTime}
              onChange={(event) => onChange({ startTime: event.target.value })}
              className="h-12 w-full rounded-lg border border-slate-300 bg-surface-container-lowest px-4 text-body-md text-on-surface"
            />
          </Field>
          <Field id="session-end" label={values.slotIntervalMinutes ? 'Last Session ends by' : 'Session end'} hint="Required">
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
            <option value="">Whole Session (no separate times)</option>
            {SLOT_INTERVAL_OPTIONS.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes} minutes
              </option>
            ))}
          </select>
        </Field>
        {slotPreview}
        {values.slotIntervalMinutes && values.daysOfWeek.length > 0 ? <div><h3 className="font-semibold text-slate-900">{words.Many} per Session</h3><p className="mt-1 text-sm text-slate-600">1 = one-on-one. Use more for groups.</p><div className="mt-3 grid gap-3 sm:grid-cols-2">{values.daysOfWeek.map(day => <Input key={day} label={ISO_WEEKDAYS.find(d => d.value === day)?.label ?? ''} aria-label={`${ISO_WEEKDAYS.find(d => d.value === day)?.label} maximum per Session`} type="number" min="1" max="100" step="1" required value={values.capacityByDay?.[day] ?? 1} onChange={e => onChange({ capacityByDay: { ...values.capacityByDay, [day]: Number(e.target.value) } })} />)}</div></div> : null}

        <div className="grid gap-3 min-[360px]:grid-cols-2">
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
        {meetingDayCount != null ? <p role="status" className="text-sm text-on-surface-variant">
          {meetingDayCount} teaching day{meetingDayCount === 1 ? '' : 's'}
          {totalSessionCount != null ? ` · ${totalSessionCount} scheduled Sessions` : ''}
        </p> : null}
      </FormSection> : null}

      {showSection('location') ? <FormSection id="course-location-heading" title="Location" compact={compact}>
        <Field id="course-location" label="Saved location" hint={locationsLoading ? 'Loading saved locations…' : undefined}>
          <select id="course-location" value={locationId || (values.location ? 'written' : '')} onChange={(event) => {
            const chosen = locations.find(location => location.id === event.target.value)
            onChange({ locationId: chosen?.id ?? null, location: chosen?.name ?? '' })
          }} className="h-12 w-full rounded-lg border border-slate-300 bg-surface-container-lowest px-4 text-body-md text-on-surface">
            <option value="">Choose a location</option>
            {!locationId && values.location ? <option value="written">{values.location} · not a saved location</option> : null}
            {locations.map(location => <option key={location.id} value={location.id}>{location.name}{location.address ? ` — ${placeLabel(location.address, location.city)}` : ''}</option>)}
          </select>
        </Field>
        <div className="flex flex-wrap items-center gap-2">
          {onAddLocation ? <Button type="button" variant="secondary" onClick={onAddLocation}><MaterialIcon name="add_location_alt" size={18} /> Add new location</Button> : null}
          {locationsError ? <span role="alert" className="text-sm text-error">{locationsError}</span> : null}
          {!locationsLoading && !locationsError && locations.length === 0 ? <span className="text-sm text-on-surface-variant">No saved locations yet.</span> : null}
        </div>
        <Field id="course-timezone" label="Location time zone" hint="Session times use this zone">
          <select id="course-timezone" required value={values.timezone} onChange={(event) => onChange({ timezone: event.target.value })} className="h-12 w-full rounded-lg border border-slate-300 bg-surface-container-lowest px-4 text-body-md text-on-surface">
            {timeZoneOptions(values.timezone).map(zone => <option key={zone} value={zone}>{zone.replaceAll('_', ' ')}</option>)}
          </select>
        </Field>
      </FormSection> : null}

      {showSection('enrollment') ? <FormSection id="course-enrollment-heading" title="Enrollment" compact={compact}>
        <Input
          label={`Maximum ${words.many} (optional)`}
          hint={availableSlotCount != null && availableSlotCount > 0 && values.daysOfWeek.length > 0 ? `${availableSlotCount * values.daysOfWeek.reduce((total, day) => total + (values.capacityByDay?.[day] ?? 1), 0)} places across your weekly times. The limit can’t be higher.` : undefined}
          error={capacityError ?? undefined}
          type="number"
          min="1"
          step="1"
          value={values.maxCapacity ?? ''}
          onChange={(event) => onChange({ maxCapacity: event.target.value ? Number(event.target.value) : null })}
        />
      </FormSection> : null}

      {showSection('payment') ? <FormSection id="course-payment-heading" title="Course payment" compact={compact}>
        <div>
          <Field id="price" label="Price per session (USD)">
            <div className="relative flex items-center">
              <span className="pointer-events-none absolute left-4 text-lg font-semibold text-primary">$</span>
              <input id="price" type="text" inputMode="decimal" value={price ?? ''} onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault() }} onChange={(event) => onPriceChange?.(event.target.value)} placeholder="15.99" className="h-14 w-full rounded-lg border border-slate-300 bg-surface-container-lowest px-4 pl-10 text-lg font-semibold text-on-surface outline-none transition focus:border-primary" />
              <span className="pointer-events-none absolute right-4 text-sm font-medium text-on-surface-variant">/ session</span>
            </div>
          </Field>
        </div>

        <Field id="payment-terms" label="Payment terms notes (optional)" hint="Shown to families">
          <textarea id="payment-terms" rows={2} value={payment_terms_notes || ''} onChange={(event) => onPaymentTermsChange?.(event.target.value)} placeholder="Add any extra payment details for families" className="min-h-20 w-full resize-y rounded-lg border border-slate-300 bg-surface-container-lowest px-4 py-3 text-body-md text-on-surface" />
        </Field>
        <div className="flat-section">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div><h3 className="font-semibold text-on-surface">Payment schedule</h3><p className="mt-1 max-w-xl text-sm text-on-surface-variant">A guide for families. It does not charge anyone.</p></div>
            <div className="grid grid-cols-2 gap-3 sm:min-w-[20rem]">
            <Field id="payment-count" label="Payments">
              <select id="payment-count" value={installmentCount} onChange={(event) => {
                const count = Number(event.target.value)
                const whole = paymentSchedule.kind === 'fixed' ? courseTotal : 100
                const share = Math.floor(whole * 100 / count) / 100
                const stages = Array.from({ length: count }, (_, index) => ({ name: `Payment ${index + 1}`, value: index === count - 1 ? Math.round((whole - share * (count - 1)) * 100) / 100 : share, dueRule: index === 0 ? 'enrollment' as const : 'course_start' as const, daysBefore: index === 0 ? 0 : 7 }))
                onChange({ payment_schedule: { ...paymentSchedule, stages } })
              }} className="h-12 w-full rounded-lg border border-slate-300 bg-surface-container-lowest px-3 text-body-md text-on-surface">{[1,2,3,4,5,6].map(count => <option key={count} value={count}>{count}</option>)}</select>
            </Field>
            <Field id="payment-split-type" label="Split by">
              <select id="payment-split-type" value={paymentSchedule.kind} onChange={event => {
                const kind = event.target.value === 'fixed' ? 'fixed' : 'percent'
                const values = paymentSchedule.stages.map(() => kind === 'percent' ? Math.floor(10000 / installmentCount) / 100 : Math.floor(courseTotal * 100 / installmentCount) / 100)
                const remainder = kind === 'percent' ? 100 : courseTotal
                const sum = values.slice(0, -1).reduce((a, b) => a + b, 0)
                values[values.length - 1] = Math.round((remainder - sum + Number.EPSILON) * 100) / 100
                onChange({ payment_schedule: { ...paymentSchedule, kind, stages: paymentSchedule.stages.map((stage,index) => ({...stage,value:values[index]})) } })
              }} className="h-12 w-full rounded-lg border border-slate-300 bg-surface-container-lowest px-3 text-body-md text-on-surface"><option value="percent">Percent</option><option value="fixed">Amount</option></select>
            </Field>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <span className="text-sm text-slate-600">Estimated Course total</span>
            <strong className="text-lg font-bold text-slate-900">{money(courseTotal, 'USD')}</strong>
            <span className="w-full text-xs text-slate-500">{meetingDayCount == null ? 'For one Session. Add season dates for the full total.' : `${sessionCount} scheduled Session${sessionCount === 1 ? '' : 's'} × per-Session price`}</span>
          </div>
          <div className="flat-list mt-4">{paymentSchedule.stages.map((stage,index) => <div key={index}>
            <div className="mb-3 flex items-baseline justify-between gap-3"><h4 className="font-semibold text-slate-900">Payment {index + 1}</h4><p className="text-base font-bold tabular-nums text-sky-800">{money(stageAmounts[index] ?? 0, 'USD')}</p></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id={`installment-value-${index}`} label={paymentSchedule.kind === 'percent' ? 'Share (%)' : 'Amount (USD)'}>
                <DecimalValueInput key={`${paymentSchedule.kind}-${installmentCount}`} id={`installment-value-${index}`} value={stage.value} onChange={value => { const stages = [...paymentSchedule.stages]; stages[index] = {...stage,value}; onChange({payment_schedule:{...paymentSchedule,stages}}) }} className="h-12 w-full rounded-lg border border-slate-300 bg-surface-container-lowest px-3 text-body-md" />
              </Field>
              <Field id={`installment-due-${index}`} label="Due">
                <select id={`installment-due-${index}`} value={stage.dueRule === 'enrollment' ? 'now' : String(stage.daysBefore)} onChange={event => { const value=event.target.value; const stages=[...paymentSchedule.stages]; stages[index]={...stage,dueRule:value==='now'?'enrollment':'course_start',daysBefore:value==='now'?0:Number(value)}; onChange({payment_schedule:{...paymentSchedule,stages}}) }} className="h-12 w-full rounded-lg border border-slate-300 bg-surface-container-lowest px-3 text-body-md"><option value="now">Due now</option><option value="7">1 week before Course starts</option><option value="1">1 day before Course starts</option><option value="0">On first day</option></select>
              </Field>
            </div>
          </div>)}</div>
          {paymentSchedule.kind === 'percent' && Math.abs(paymentSchedule.stages.reduce((sum, stage) => sum + stage.value, 0) - 100) > 0.001 ? <p role="alert" className="mt-3 text-sm text-error">Installment percentages must total 100%.</p> : null}
          {paymentSchedule.kind === 'fixed' && Math.abs(paymentSchedule.stages.reduce((sum, stage) => sum + stage.value, 0) - courseTotal) > 0.009 ? <p role="alert" className="mt-3 text-sm text-error">Fixed installment amounts must total {money(courseTotal, 'USD')}.</p> : null}
        </div>
      </FormSection> : null}
    </>
  )
}
