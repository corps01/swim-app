import { sessionQuestionLabel } from './sessionTerminology'
import type { AnswerSnapshot, FormInputType } from '../types/questionnaire'
import type {
  BudsDailyEntry,
  BudsDayOfWeek,
  BudsReportPeriod,
  BudsUrineOutput,
} from '../types/budsReport'
import { MIN_SLEEP_HOURS, parseSleepHours } from './budsFitness'
import { isoWeekdayFromDateKey } from './timeZone/calendar'

/** Seeded ISR BUDS question text by question_bank.bank_order (docs/sql/07 and 10). */
export const BUDS_BANK_QUESTION_TEXT: Record<number, string> = {
  1: 'Were all bowel movements since the last session normal in consistency and schedule?',
  2: 'Was urine output more, normal, or less than usual in the hour after the last session?',
  3: 'Has urination frequency/amount been normal since the last session?',
  4: 'Explanation for any changes to bowel & urine',
  5: 'What has your child had to eat or drink in the last two hours? Please note when.',
  6: 'Please list any new foods given since the last session, as well as any reaction to the new food.',
  7: "Was your child's sleep/nap schedule typical since the last session?",
  8: 'Did your child fall asleep within 10 minutes of the last session?',
  9: 'Explanation for any changes to sleep',
  10: "Have there been any changes to your child's activity/energy level or normal routine since the last session?",
  11: 'Has your child been swimming or in the water (other than bathing) since the last session?',
  12: 'Has your child had any illnesses, seizures, fever >100.5, vomiting or skin rashes since the last session?',
  13: 'Has your child had any injuries or required any medical attention (including MD appts)?',
  14: 'Has your child taken any medication since the last session?',
  15: 'Explanation for YES answers and list ALL medications',
  16: "Child's temperature within one hour of session and/or 24 hour activity notes (if required)",
  17: 'Do you have any questions or concerns about your child participating in sessions today, or about your child\'s progression so far?',
  18: 'Explanation for any missed sessions/session notes',
  19: 'Fever since the last session?',
  20: 'Vomiting since the last session?',
  21: 'Diarrhea since the last session?',
  22: 'Time of last meal (pool local time)',
  23: 'Hours of sleep since the last session',
}

const DAY_NAMES: BudsDayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

export function normalizeQuestionText(text: string): string {
  return sessionQuestionLabel(text)
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/[?.:\s]+$/, '')
    .trim()
}

/** Text → bank order, seeded with the default bank so older snapshots still match. */
export function buildBudsBankOrderIndex(rows: Array<{ question_text: string; bank_order: number | null }>): Map<string, number> {
  const index = new Map<string, number>()
  for (const [order, text] of Object.entries(BUDS_BANK_QUESTION_TEXT)) {
    index.set(normalizeQuestionText(text), Number(order))
  }
  for (const row of rows) {
    if (typeof row.bank_order === 'number') index.set(normalizeQuestionText(row.question_text), row.bank_order)
  }
  return index
}

export function parseAnswerSnapshots(value: unknown): AnswerSnapshot[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const row = item as Record<string, unknown>
    const inputType = row.input_type
    if (typeof row.question_text !== 'string' || typeof row.answer !== 'string') return []
    if (inputType !== 'text' && inputType !== 'textarea' && inputType !== 'yes_no' && inputType !== 'select') return []
    return [{ question_text: row.question_text, input_type: inputType as FormInputType, answer: row.answer }]
  })
}

function yesNo(value: string | undefined): boolean | null {
  const trimmed = value?.trim().toLowerCase()
  if (trimmed === 'yes') return true
  if (trimmed === 'no') return false
  return null
}

function urine(value: string | undefined): BudsUrineOutput | null {
  const trimmed = value?.trim().toLowerCase()
  if (trimmed === 'normal' || trimmed === 'more' || trimmed === 'less') return trimmed
  return null
}

function text(value: string | undefined): string | undefined {
  const trimmed = value?.trim()
  return trimmed ? trimmed : undefined
}

function anyTrue(values: Array<boolean | null>): boolean | null {
  if (values.some((value) => value === true)) return true
  if (values.some((value) => value === false)) return false
  return null
}

export function dayOfWeekFromDateKey(dateKey: string): BudsDayOfWeek {
  return DAY_NAMES[isoWeekdayFromDateKey(dateKey) - 1] ?? 'Monday'
}

/**
 * Maps one frozen BUDS submission to a report entry.
 * Returns null when none of the answers belong to the ISR BUDS bank.
 */
export function budsEntryFromAnswers(
  date: string,
  answers: AnswerSnapshot[],
  bankOrderIndex: Map<string, number>,
  signedAt?: string,
): BudsDailyEntry | null {
  const byOrder = new Map<number, string>()
  const otherAnswers: AnswerSnapshot[] = []
  for (const answer of answers) {
    const order = bankOrderIndex.get(normalizeQuestionText(answer.question_text))
    if (order !== undefined) byOrder.set(order, answer.answer)
    else otherAnswers.push(answer)
  }
  if (byOrder.size === 0) return null

  const changedActivity = yesNo(byOrder.get(10))
  const temperatureNotes = text(byOrder.get(16))

  return {
    date,
    dayOfWeek: dayOfWeekFromDateKey(date),
    bowelNormal: yesNo(byOrder.get(1)),
    urineOutput: urine(byOrder.get(2)),
    urinationFrequencyNormal: yesNo(byOrder.get(3)),
    bowelUrineExplanation: text(byOrder.get(4)),
    dietTwoHours: text(byOrder.get(5)) ?? '',
    dietNewFoods: text(byOrder.get(6)),
    sleepScheduleTypical: yesNo(byOrder.get(7)),
    sleepFellAsleepWithin10Min: yesNo(byOrder.get(8)),
    sleepExplanation: text(byOrder.get(9)),
    // The form asks whether anything *changed*, so "yes" means activity was not normal.
    activityLevelNormal: changedActivity === null ? null : !changedActivity,
    swimmingSinceLastSession: yesNo(byOrder.get(11)),
    illnessOrSymptoms: anyTrue([
      yesNo(byOrder.get(12)),
      yesNo(byOrder.get(19)),
      yesNo(byOrder.get(20)),
      yesNo(byOrder.get(21)),
    ]),
    injuryOrMedicalAttention: yesNo(byOrder.get(13)),
    medicationTaken: yesNo(byOrder.get(14)),
    medicationAndYesExplanation: text(byOrder.get(15)),
    childTemperatureOneHour: temperatureNotes,
    questionsOrConcerns: yesNo(byOrder.get(17)),
    missedSessionExplanation: text(byOrder.get(18)),
    lastMealTime: text(byOrder.get(22)),
    sleepHours: parseSleepHours(byOrder.get(23) ?? ''),
    signedAt,
    otherAnswers: otherAnswers.length > 0 ? otherAnswers : undefined,
  }
}

export type BudsFlagSeverity = 'safety' | 'caution'

export interface BudsFlag {
  severity: BudsFlagSeverity
  domain: 'bowel_urine' | 'diet_sleep' | 'safety'
  label: string
  /** Compact label for grid cells. */
  short: string
  detail?: string
}

/** Answers that warrant instructor attention, in form order. */
export function budsEntryFlags(entry: BudsDailyEntry): BudsFlag[] {
  const flags: BudsFlag[] = []
  if (entry.bowelNormal === false) {
    flags.push({ severity: 'caution', domain: 'bowel_urine', short: 'Bowel', label: 'Bowel changes', detail: entry.bowelUrineExplanation })
  }
  if (entry.urineOutput === 'more' || entry.urineOutput === 'less') {
    flags.push({
      severity: 'caution',
      domain: 'bowel_urine',
      short: `Urine ${entry.urineOutput}`,
      label: `Urine output ${entry.urineOutput} than usual`,
      detail: entry.bowelUrineExplanation,
    })
  }
  if (entry.urinationFrequencyNormal === false) {
    flags.push({
      severity: 'caution',
      domain: 'bowel_urine',
      short: 'Urination',
      label: 'Urination frequency changed',
      detail: entry.bowelUrineExplanation,
    })
  }
  if (entry.sleepScheduleTypical === false) {
    flags.push({ severity: 'caution', domain: 'diet_sleep', short: 'Sleep', label: 'Sleep not typical', detail: entry.sleepExplanation })
  }
  if (typeof entry.sleepHours === 'number' && entry.sleepHours < MIN_SLEEP_HOURS) {
    flags.push({ severity: 'caution', domain: 'diet_sleep', short: `${entry.sleepHours}h sleep`, label: `Only ${entry.sleepHours} hrs sleep` })
  }
  if (entry.activityLevelNormal === false) {
    flags.push({ severity: 'caution', domain: 'safety', short: 'Activity', label: 'Activity/energy or routine changed' })
  }
  if (entry.swimmingSinceLastSession === true) {
    flags.push({ severity: 'caution', domain: 'safety', short: 'Swam', label: 'Swimming since last session' })
  }
  if (entry.illnessOrSymptoms === true) {
    flags.push({
      severity: 'safety',
      domain: 'safety',
      short: 'Illness',
      label: 'Illness, fever, vomiting, seizures or rash',
      detail: entry.medicationAndYesExplanation,
    })
  }
  if (entry.injuryOrMedicalAttention === true) {
    flags.push({
      severity: 'safety',
      domain: 'safety',
      short: 'Injury',
      label: 'Injury or medical attention',
      detail: entry.medicationAndYesExplanation,
    })
  }
  if (entry.medicationTaken === true) {
    flags.push({ severity: 'safety', domain: 'safety', short: 'Meds', label: 'Medication taken', detail: entry.medicationAndYesExplanation })
  }
  if (entry.questionsOrConcerns === true) {
    flags.push({ severity: 'caution', domain: 'safety', short: 'Questions', label: 'Parent has questions or concerns', detail: entry.questionsExplanation })
  }
  return flags
}

/** Pure date-only arithmetic on YYYY-MM-DD keys (no timezone involved). */
export function shiftDateKey(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split('-').map(Number)
  const shifted = new Date(Date.UTC(year, month - 1, day + days, 12))
  return shifted.toISOString().slice(0, 10)
}

export function datesInRange(start: string, end: string): string[] {
  const dates: string[] = []
  for (let key = start; key <= end; key = shiftDateKey(key, 1)) dates.push(key)
  return dates
}

export interface BudsReportRange {
  /** First day shown in the report. */
  start: string
  /** Last day shown in the report (Friday for weekly). */
  end: string
  /** Last day to fetch; weekly reports also fetch the weekend to note any check-ins there. */
  fetchEnd: string
}

export function budsReportRange(period: BudsReportPeriod, anchorDate: string): BudsReportRange {
  if (period === 'daily') return { start: anchorDate, end: anchorDate, fetchEnd: anchorDate }
  if (period === 'weekly') {
    const monday = shiftDateKey(anchorDate, 1 - isoWeekdayFromDateKey(anchorDate))
    return { start: monday, end: shiftDateKey(monday, 4), fetchEnd: shiftDateKey(monday, 6) }
  }
  const [year, month] = anchorDate.split('-').map(Number)
  const start = `${year}-${String(month).padStart(2, '0')}-01`
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const end = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
  return { start, end, fetchEnd: end }
}

function ordinal(day: number): string {
  const mod100 = day % 100
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`
  if (day % 10 === 1) return `${day}st`
  if (day % 10 === 2) return `${day}nd`
  if (day % 10 === 3) return `${day}rd`
  return `${day}th`
}

/** "June 9th" */
export function formatBudsDayLabel(dateKey: string): string {
  const [, month, day] = dateKey.split('-').map(Number)
  return `${MONTH_NAMES[month - 1]} ${ordinal(day)}`
}

/** "Monday, June 9th, 2026" */
export function formatBudsLongDate(dateKey: string): string {
  return `${dayOfWeekFromDateKey(dateKey)}, ${formatBudsDayLabel(dateKey)}, ${dateKey.slice(0, 4)}`
}

/** "June 2026" */
export function formatBudsMonthLabel(dateKey: string): string {
  const [year, month] = dateKey.split('-').map(Number)
  return `${MONTH_NAMES[month - 1]} ${year}`
}

export function budsPeriodLabel(period: BudsReportPeriod, range: BudsReportRange): string {
  if (period === 'daily') return formatBudsLongDate(range.start)
  if (period === 'weekly') return `${formatBudsDayLabel(range.start)} - ${formatBudsDayLabel(range.end)}`
  return formatBudsMonthLabel(range.start)
}
