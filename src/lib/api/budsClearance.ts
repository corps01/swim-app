import {
  evaluateBudsFitness,
  fitnessAnswersFromSnapshots,
  formatClearanceClock,
  type DeckFitnessStatus,
  type ParentClearanceStatus,
} from '../budsFitness'
import { formatAppError, throwIfSupabaseError } from '../errors'
import { ISR_BUDS_CATEGORY } from '../formQuestions'
import { getSupabaseClient } from '../supabase'
import { shiftCalendarDate } from '../instructorCalendar'
import { clockLabel, sessionDateLabel } from '../scheduleText'
import { formatCalendarDateKey, formatDeviceCalendarDateKey } from '../timeZone/calendar'
import { POOL_TIMEZONE_API_FALLBACK } from '../timeZone/pool'
import { zonedWallTimeToUtc } from '../timeZone/zonedTime'
import { fetchFamilySessions, fetchInstructorSessions, type FamilySession } from './schedule'
import type { AnswerSnapshot } from '../../types/questionnaire'

export interface TodayClearance {
  childId: string
  swimmerName: string
  courseId: string
  courseName: string
  templateId: string
  timeZone: string
  sessionDate: string
  sessionTimeLabel: string
  /** UTC instant the session starts, used for the parent countdown. */
  sessionStartsAt: string
  status: ParentClearanceStatus
  clearanceTimeLabel: string | null
  /** Short reasons behind the status, such as a reported symptom. */
  reasons: string[]
}

export interface DeckFitness {
  childId: string
  status: DeckFitnessStatus
  /** One-line reason shown beside the deck badge. */
  detail: string | null
  /** Today's signed BUDS submission, when one exists. */
  submissionId: string | null
}

interface ClearanceEnrollment {
  childId: string
  swimmerName: string
  courseId: string
}

function dateOnly(value: unknown): string {
  return typeof value === 'string' ? value.slice(0, 10) : ''
}

function missingSchema(error: unknown, token: string): boolean {
  if (!error || typeof error !== 'object') return false
  const message = String((error as { message?: string }).message ?? '').toLowerCase()
  return message.includes(token.toLowerCase())
}

function schemaHint(error: unknown): never {
  const message = formatAppError(error).trim().replace(/\.+$/, '')
  if (missingSchema(error, 'session_date')) {
    throw new Error(message)
  }
  throw new Error(message)
}

async function loadBudsTemplateIds(courseIds: string[]): Promise<Map<string, string[]>> {
  const supabase = getSupabaseClient()
  const [bankResult, linksResult] = await Promise.all([
    supabase.from('question_bank').select('id').eq('category', ISR_BUDS_CATEGORY),
    supabase
      .from('class_forms')
      .select('class_id, template_id, form_templates(is_active, form_template_questions(question_id))')
      .in('class_id', courseIds),
  ])
  throwIfSupabaseError(bankResult.error)
  throwIfSupabaseError(linksResult.error)

  const budsQuestionIds = new Set<string>()
  for (const row of bankResult.data ?? []) {
    const id = (row as { id?: unknown }).id
    if (typeof id === 'string') budsQuestionIds.add(id)
  }

  const templatesByCourse = new Map<string, string[]>()
  for (const row of linksResult.data ?? []) {
    const record = row as Record<string, unknown>
    if (typeof record.class_id !== 'string' || typeof record.template_id !== 'string') continue
    const template = Array.isArray(record.form_templates) ? record.form_templates[0] : record.form_templates
    if (!template || typeof template !== 'object') continue
    if ((template as { is_active?: unknown }).is_active === false) continue
    const links = (template as { form_template_questions?: unknown }).form_template_questions
    const usesBuds = Array.isArray(links)
      && links.some((link) => {
        const questionId = (link as { question_id?: unknown }).question_id
        return typeof questionId === 'string' && budsQuestionIds.has(questionId)
      })
    if (!usesBuds) continue
    const list = templatesByCourse.get(record.class_id) ?? []
    list.push(record.template_id)
    templatesByCourse.set(record.class_id, list)
  }
  return templatesByCourse
}

interface DaySubmission {
  id: string | null
  childId: string
  courseId: string
  templateId: string
  signedAt: string
  sessionDate: string | null
  answers: AnswerSnapshot[]
}

function parseAnswers(value: unknown): AnswerSnapshot[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const row = item as Record<string, unknown>
    if (typeof row.question_text !== 'string' || typeof row.answer !== 'string') return []
    const inputType = row.input_type
    if (inputType !== 'text' && inputType !== 'textarea' && inputType !== 'yes_no' && inputType !== 'select') {
      return []
    }
    return [{ question_text: row.question_text, input_type: inputType, answer: row.answer }]
  })
}

async function loadSubmissions(courseIds: string[], childIds: string[], templateIds: string[]): Promise<DaySubmission[]> {
  if (courseIds.length === 0 || childIds.length === 0 || templateIds.length === 0) return []
  const supabase = getSupabaseClient()
  const withSession = await supabase
    .from('form_submissions')
    .select('id, child_id, class_id, template_id, signed_at, answers_json, session_date')
    .in('class_id', courseIds)
    .in('child_id', childIds)
    .in('template_id', templateIds)

  const rows = withSession.error && missingSchema(withSession.error, 'session_date')
    ? await supabase
        .from('form_submissions')
        .select('id, child_id, class_id, template_id, signed_at, answers_json')
        .in('class_id', courseIds)
        .in('child_id', childIds)
        .in('template_id', templateIds)
    : withSession

  if (rows.error) schemaHint(rows.error)

  return (rows.data ?? []).flatMap((row) => {
    const record = row as Record<string, unknown>
    if (
      typeof record.child_id !== 'string' ||
      typeof record.class_id !== 'string' ||
      typeof record.template_id !== 'string' ||
      typeof record.signed_at !== 'string'
    ) {
      return []
    }
    return [
      {
        id: typeof record.id === 'string' ? record.id : null,
        childId: record.child_id,
        courseId: record.class_id,
        templateId: record.template_id,
        signedAt: record.signed_at,
        sessionDate: typeof record.session_date === 'string' ? dateOnly(record.session_date) : null,
        answers: parseAnswers(record.answers_json),
      },
    ]
  })
}

function submissionForDay(rows: DaySubmission[], childId: string, courseId: string, dateKey: string, timeZone: string) {
  const matches = rows.filter((row) => {
    if (row.childId !== childId || row.courseId !== courseId) return false
    if (row.sessionDate) return row.sessionDate === dateKey
    const signed = new Date(row.signedAt)
    return !Number.isNaN(signed.getTime()) && formatCalendarDateKey(signed, timeZone) === dateKey
  })
  matches.sort((a, b) => {
    if (Boolean(a.sessionDate) !== Boolean(b.sessionDate)) return a.sessionDate ? -1 : 1
    return b.signedAt.localeCompare(a.signedAt)
  })
  return matches[0] ?? null
}

function decideStatus(
  submission: DaySubmission | null,
  sessionStart: Date,
  timeZone: string,
): { status: ParentClearanceStatus; clearanceTimeLabel: string | null; reasons: string[] } {
  if (!submission) return { status: 'MISSING', clearanceTimeLabel: null, reasons: [] }
  const parsed = fitnessAnswersFromSnapshots(submission.answers)
  const evaluation = evaluateBudsFitness(parsed, sessionStart, timeZone)
  const clearanceTimeLabel = evaluation.clearanceAt ? formatClearanceClock(evaluation.clearanceAt, timeZone) : null
  const reasons: string[] = []
  if (parsed.fever) reasons.push('Fever since the last session')
  if (parsed.vomiting) reasons.push('Vomiting since the last session')
  if (parsed.diarrhea) reasons.push('Diarrhea since the last session')
  if (evaluation.status === 'HOLD_DIET') {
    reasons.push(
      clearanceTimeLabel
        ? `Last meal is inside 2 hours of the session. Ready at ${clearanceTimeLabel}`
        : 'Last meal is inside 2 hours of course',
    )
  }
  if (evaluation.status === 'FLAGGED_CAUTION') {
    reasons.push(
      parsed.sleepHours != null
        ? `${parsed.sleepHours} hours of sleep, under the 6-hour line`
        : 'Under 6 hours of sleep',
    )
  }
  return { status: evaluation.status, clearanceTimeLabel, reasons }
}

export interface ParentCourseOutlook {
  childId: string
  courseId: string
  courseName: string
  meetsToday: boolean
  sessionTimeLabel: string | null
  /** End of today's session, such as "2:00 PM", when the schedule has one. */
  sessionEndLabel: string | null
  sessionStartsAt: string | null
  sessionEndsAt: string | null
  templateId: string | null
  status: ParentClearanceStatus | null
  clearanceTimeLabel: string | null
  reasons: string[]
  /** Next meeting after today, such as "Fri, Jan 8, 4:00 PM". */
  nextLabel: string | null
  nextStartsAt: string | null
  /** Today's Session as the server resolved it, cancelled or not. */
  today: FamilySession | null
  next: FamilySession | null
}

/** Today's session, when the pool calendar has one, plus the next meeting for other days. */
export async function fetchParentCourseOutlook(enrollments: ClearanceEnrollment[]): Promise<ParentCourseOutlook[]> {
  const pairs = enrollments.filter((row) => row.childId && row.courseId)
  const courseIds = [...new Set(pairs.map((row) => row.courseId))]
  const childIds = [...new Set(pairs.map((row) => row.childId))]
  if (courseIds.length === 0) return []

  const now = new Date()
  // A day either side covers every pool time zone.
  const yesterday = shiftCalendarDate(formatDeviceCalendarDateKey(now), -1)
  const [courses, templatesByCourse, sessions] = await Promise.all([
    getSupabaseClient().from('classes').select('id, name, timezone').in('id', courseIds),
    loadBudsTemplateIds(courseIds),
    fetchFamilySessions(yesterday, shiftCalendarDate(yesterday, 122)),
  ])
  throwIfSupabaseError(courses.error)
  const submissions = await loadSubmissions(courseIds, childIds, [...new Set([...templatesByCourse.values()].flat())])

  return pairs.flatMap((pair) => {
    const course = (courses.data ?? []).find((row) => row.id === pair.courseId)
    if (!course) return []
    const timeZone = course.timezone || POOL_TIMEZONE_API_FALLBACK
    const dateKey = formatCalendarDateKey(now, timeZone)
    const own = sessions.filter((row) => row.child_id === pair.childId && row.class_id === pair.courseId && row.date >= dateKey)
    const today = own.find((row) => row.date === dateKey && !row.cancelled) ?? own.find((row) => row.date === dateKey) ?? null
    const next = own.find((row) => row.date > dateKey && !row.cancelled) ?? null
    const meets = today && !today.cancelled ? today : null
    const templateId = templatesByCourse.get(pair.courseId)?.[0] ?? null
    const decision = meets && templateId
      ? decideStatus(submissionForDay(submissions, pair.childId, pair.courseId, dateKey, timeZone), new Date(meets.starts_at), timeZone)
      : null
    return [{
      childId: pair.childId,
      courseId: pair.courseId,
      courseName: course.name ?? 'Course',
      meetsToday: Boolean(meets),
      sessionTimeLabel: meets && clockLabel(meets.start),
      sessionEndLabel: meets && clockLabel(meets.end),
      sessionStartsAt: meets && meets.starts_at,
      sessionEndsAt: meets && meets.ends_at,
      templateId,
      status: decision?.status ?? null,
      clearanceTimeLabel: decision?.clearanceTimeLabel ?? null,
      reasons: decision?.reasons ?? [],
      nextLabel: next && `${sessionDateLabel(next.date)}, ${clockLabel(next.start)}`,
      nextStartsAt: next && next.starts_at,
      today,
      next,
    }]
  })
}

/** Color-coded fitness for the students booked on a deck date. */
export async function fetchDeckFitness(input: {
  courseId: string
  childIds: string[]
  dateKey: string
  timeZone: string
  /** Used for students on the roster who have no time of their own yet. */
  startTime: string | null
}): Promise<Map<string, DeckFitness>> {
  const result = new Map<string, DeckFitness>()
  const childIds = [...new Set(input.childIds.filter(Boolean))]
  if (childIds.length === 0) return result

  const templateIds = (await loadBudsTemplateIds([input.courseId])).get(input.courseId) ?? []
  if (templateIds.length === 0) return result

  const [sessions, submissions] = await Promise.all([
    fetchInstructorSessions(input.dateKey, input.dateKey, input.courseId),
    loadSubmissions([input.courseId], childIds, templateIds),
  ])
  for (const childId of childIds) {
    const booked = sessions.find((row) => !row.cancelled && row.students.some((student) => student.id === childId))
    const start = booked ? new Date(booked.starts_at) : input.startTime ? zonedWallTimeToUtc(input.dateKey, input.startTime, input.timeZone) : null
    if (!start) continue
    const submission = submissionForDay(submissions, childId, input.courseId, input.dateKey, input.timeZone)
    const decision = decideStatus(submission, start, input.timeZone)
    result.set(childId, {
      childId,
      status: decision.status,
      detail: decision.reasons[0] ?? null,
      submissionId: decision.status === 'MISSING' ? null : submission?.id ?? null,
    })
  }

  return result
}
