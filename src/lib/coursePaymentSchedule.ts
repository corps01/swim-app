import type { CoursePaymentSchedule } from '../types/course'
import { money } from './billing'

/** Treat the old standalone percentage placeholder as an empty optional note. */
export function normalizePaymentTermsNote(value: string | null | undefined): string | null {
  const note = value?.trim()
  return !note || note === '50%' ? null : value ?? null
}

/** One full payment at enrollment is the form's starting point, not a schedule anyone set up. */
export function isDefaultPaymentSchedule(schedule: CoursePaymentSchedule | null | undefined): boolean {
  return !schedule || (schedule.kind === 'percent' && schedule.stages.length === 1 && schedule.stages[0].value === 100 && schedule.stages[0].dueRule === 'enrollment')
}

export function estimateCourseTotal(price: number | string | null | undefined, sessionCount: number | null): { amount: number; sessionCount: number } {
  const count = sessionCount ?? 1
  const perSession = Number(price)
  return { amount: Number.isFinite(perSession) ? Math.round((perSession * count + Number.EPSILON) * 100) / 100 : 0, sessionCount: count }
}

export function validateCoursePaymentSchedule(schedule: CoursePaymentSchedule | null | undefined, total: number): string | null {
  if (!schedule) return null
  if (schedule.stages.length < 1 || schedule.stages.length > 6) return 'Choose between 1 and 6 installments.'
  if (schedule.stages.some((stage) => !Number.isFinite(stage.value) || stage.value < 0 || Math.abs(stage.value * 100 - Math.round(stage.value * 100)) > 0.000001)) return 'Enter nonnegative installment values with up to two decimal places.'
  const sum = schedule.stages.reduce((value, stage) => value + stage.value, 0)
  if (schedule.kind === 'percent' && Math.abs(sum - 100) > 0.001) return 'Installment percentages must total 100%.'
  if (schedule.kind === 'fixed' && Math.abs(sum - total) > 0.009) return `Fixed installment amounts must total ${money(total, 'USD')}.`
  return null
}

export function courseInstallmentAmounts(schedule: CoursePaymentSchedule, total: number): number[] {
  if (schedule.kind === 'fixed') return schedule.stages.map((stage) => stage.value)
  let allocated = 0
  return schedule.stages.map((stage, index) => {
    const amount = index === schedule.stages.length - 1
      ? Math.round((total - allocated + Number.EPSILON) * 100) / 100
      : Math.floor((total * stage.value + Number.EPSILON)) / 100
    allocated += amount
    return amount
  })
}
