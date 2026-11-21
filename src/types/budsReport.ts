import type { AnswerSnapshot } from './questionnaire'

export type BudsDayOfWeek = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday'

export type BudsUrineOutput = 'normal' | 'more' | 'less'

export type BudsReportPeriod = 'daily' | 'weekly' | 'monthly'

/**
 * One day's ISR Daily BUDS answers.
 * Yes/no fields are `null` when the parent's form did not ask or answer the question,
 * so the report shows a blank instead of a false "No".
 */
export interface BudsDailyEntry {
  /** YYYY-MM-DD (pool-local session day). */
  date: string
  dayOfWeek: BudsDayOfWeek
  bowelNormal: boolean | null
  urineOutput: BudsUrineOutput | null
  urinationFrequencyNormal: boolean | null
  bowelUrineExplanation?: string
  /** What/when the child ate or drank in the last two hours. */
  dietTwoHours: string
  /** New foods and any reactions. */
  dietNewFoods?: string
  sleepScheduleTypical: boolean | null
  sleepFellAsleepWithin10Min: boolean | null
  sleepExplanation?: string
  activityLevelNormal: boolean | null
  swimmingSinceLastSession: boolean | null
  /** Fever >100.5, vomiting, diarrhea, rash, seizures, etc. */
  illnessOrSymptoms: boolean | null
  injuryOrMedicalAttention: boolean | null
  medicationTaken: boolean | null
  medicationAndYesExplanation?: string
  childTemperatureOneHour?: string
  activityNotes24Hr?: string
  questionsOrConcerns: boolean | null
  questionsExplanation?: string
  missedSessionExplanation?: string
  /** Fitness intake: last meal clock as the parent entered it. */
  lastMealTime?: string
  /** Fitness intake: reported hours of sleep. */
  sleepHours?: number | null
  /** ISO timestamp the parent signed the check-in. */
  signedAt?: string
  /** Answers to questions outside the ISR BUDS bank (e.g. custom questions on the daily form), in form order. */
  otherAnswers?: AnswerSnapshot[]
}

export interface BudsSessionAttendance {
  date: string
  mark: 'present' | 'absent'
}

/** Parent signature printed on a single-submission export. */
export interface BudsReportSignature {
  signerName: string
  /** ISO timestamp. */
  signedAt: string
  legalText: string | null
  /** PNG/JPEG data URL from the signature pad. */
  imageDataUrl: string | null
}

export interface BudsReportPayload {
  childName: string
  /** Header label, e.g. "June 9th - June 13th". */
  weekOf: string
  retProtocols?: string
  instructorName?: string
  period: BudsReportPeriod
  entries: BudsDailyEntry[]
  /** First day covered (YYYY-MM-DD): the day, the Monday of the week, or the 1st of the month. */
  startDate?: string
  /** Last day covered (YYYY-MM-DD). */
  endDate?: string
  /** Deck attendance marks used for sessions completed vs. missed. */
  attendance?: BudsSessionAttendance[]
  /** Daily exports of one signed check-in append the parent's agreement and signature. */
  signature?: BudsReportSignature
}
