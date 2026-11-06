import {
  evaluateBudsFitness,
  fitnessAnswersFromSnapshots,
  formatClearanceClock,
  type DeckFitnessStatus,
  type ParentClearanceStatus,
} from '../budsFitness'
import { formatAppError, throwIfSupabaseError } from '../errors'
import { shiftClockForScheduleOverride } from '../classSchedule'
import { ISR_BUDS_CATEGORY } from '../formQuestions'
import { getSupabaseClient } from '../supabase'
import {
  addCalendarDays,
  calendarWeekdayLong,
  formatCalendarDateKey,
  isoWeekdayFromDateKey,
} from '../timeZone/calendar'
import { POOL_TIMEZONE_API_FALLBACK } from '../timeZone/pool'
import { zonedWallTimeToUtc } from '../timeZone/zonedTime'
import {
  assignedSlotRange,
  formatTime12h,
  parseSlotInterval,
  type LessonSlotAssignment,
} from '../classSchedule'
import { assignmentForWeekday, fetchSlotAssignments } from './classSlots'
import type { AnswerSnapshot } from '../../types/questionnaire'

export interface TodayClearance {
  childId: string
  swimmerName: string
  classId: string
  className: string
  templateId: string
  timeZone: string
  sessionDate: string
  classTimeLabel: string
  /** UTC instant the lesson starts, used for the parent countdown. */
  classStartsAt: string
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
  classId: string
}

interface ScheduleRule {
  classId: string
  dayOfWeek: number
  startTime: string
  endTime: string | null
  effectiveFrom: string
  effectiveUntil: string | null
}

interface ScheduleException {
  classId: string
  date: string
  isCancelled: boolean
  overrideStartTime: string | null
  overrideEndTime: string | null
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
    throw new Error(`${message}. Run docs/sql/10-buds-fitness.sql in the Supabase SQL editor.`)
  }
  throw new Error(message)
}

async function loadBudsTemplateIds(classIds: string[]): Promise<Map<string, string[]>> {
  const supabase = getSupabaseClient()
  const [bankResult, linksResult] = await Promise.all([
    supabase.from('question_bank').select('id').eq('category', ISR_BUDS_CATEGORY),
    supabase
      .from('class_forms')
      .select('class_id, template_id, form_templates(is_active, form_template_questions(question_id))')
      .in('class_id', classIds),
  ])
  throwIfSupabaseError(bankResult.error)
  throwIfSupabaseError(linksResult.error)

  const budsQuestionIds = new Set<string>()
  for (const row of bankResult.data ?? []) {
    const id = (row as { id?: unknown }).id
    if (typeof id === 'string') budsQuestionIds.add(id)
  }

  const templatesByClass = new Map<string, string[]>()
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
    const list = templatesByClass.get(record.class_id) ?? []
    list.push(record.template_id)
    templatesByClass.set(record.class_id, list)
  }
  return templatesByClass
}

async function loadSchedule(
  classIds: string[],
): Promise<{ rules: ScheduleRule[]; exceptions: ScheduleException[] }> {
  const supabase = getSupabaseClient()
  const [rulesResult, exceptionsResult] = await Promise.all([
    supabase
      .from('class_schedule_rules')
      .select('class_id, day_of_week, start_time, end_time, effective_from, effective_until')
      .in('class_id', classIds),
    supabase
      .from('class_schedule_exceptions')
      .select('class_id, exception_date, is_cancelled, override_start_time, override_end_time')
      .in('class_id', classIds),
  ])
  throwIfSupabaseError(rulesResult.error)
  throwIfSupabaseError(exceptionsResult.error)

  const rules: ScheduleRule[] = (rulesResult.data ?? []).flatMap((row) => {
    const record = row as Record<string, unknown>
    if (typeof record.class_id !== 'string' || typeof record.day_of_week !== 'number') return []
    if (typeof record.start_time !== 'string' || typeof record.effective_from !== 'string') return []
    return [
      {
        classId: record.class_id,
        dayOfWeek: record.day_of_week,
        startTime: record.start_time,
        endTime: typeof record.end_time === 'string' ? record.end_time : null,
        effectiveFrom: dateOnly(record.effective_from),
        effectiveUntil: record.effective_until ? dateOnly(record.effective_until) : null,
      },
    ]
  })

  const exceptions: ScheduleException[] = (exceptionsResult.data ?? []).flatMap((row) => {
    const record = row as Record<string, unknown>
    if (typeof record.class_id !== 'string') return []
    const date = dateOnly(record.exception_date)
    if (!date) return []
    return [
      {
        classId: record.class_id,
        date,
        isCancelled: record.is_cancelled !== false,
        overrideStartTime: typeof record.override_start_time === 'string' ? record.override_start_time : null,
        overrideEndTime: typeof record.override_end_time === 'string' ? record.override_end_time : null,
      },
    ]
  })

  return { rules, exceptions }
}

function slotForDay(classId: string, dateKey: string, rules: ScheduleRule[], exceptions: ScheduleException[]): { startTime: string; endTime: string | null; recurringStartTime: string } | null {
  const exception = exceptions.find(row => row.classId === classId && row.date === dateKey)
  if (exception?.isCancelled && !exception.overrideStartTime) return null
  const weekday = isoWeekdayFromDateKey(dateKey)
  const rule = rules.filter(row => row.classId === classId && row.dayOfWeek === weekday && dateKey >= row.effectiveFrom && (!row.effectiveUntil || dateKey <= row.effectiveUntil)).sort((a,b)=>a.startTime.localeCompare(b.startTime))[0]
  if (!rule) return null
  return { startTime: exception?.overrideStartTime ?? rule.startTime, endTime: exception?.overrideEndTime ?? rule.endTime, recurringStartTime: rule.startTime }
}

function startTimeForDay(
  classId: string,
  dateKey: string,
  rules: ScheduleRule[],
  exceptions: ScheduleException[],
): string | null {
  return slotForDay(classId, dateKey, rules, exceptions)?.startTime ?? null
}

function lessonKey(childId: string, classId: string): string {
  return `${childId}:${classId}`
}

function applyAssignedLesson(
  block: { startTime: string; endTime: string | null; recurringStartTime?: string },
  assigned: { startTime: string; endTime: string | null } | undefined,
): { startTime: string; endTime: string | null } {
  if (!assigned) return block
  const startTime = block.recurringStartTime && block.startTime !== block.recurringStartTime
    ? shiftClockForScheduleOverride(assigned.startTime, block.recurringStartTime, block.startTime)
    : assigned.startTime
  return { startTime, endTime: assigned.endTime }
}

async function loadAssignedLessonMaps(
  pairs: Array<{ childId: string; classId: string }>,
): Promise<{
  assignments: Map<string, LessonSlotAssignment[]>
  intervalByClass: Map<string, number | null>
}> {
  const empty = {
    assignments: new Map<string, LessonSlotAssignment[]>(),
    intervalByClass: new Map<string, number | null>(),
  }
  const classIds = [...new Set(pairs.map((row) => row.classId))]
  const childIds = [...new Set(pairs.map((row) => row.childId))]
  if (classIds.length === 0 || childIds.length === 0) return empty

  const supabase = getSupabaseClient()
  const [classResult, assignments] = await Promise.all([
    supabase.from('classes').select('id, slot_interval_minutes').in('id', classIds),
    fetchSlotAssignments(classIds, childIds),
  ])
  if (classResult.error) {
    if (missingSchema(classResult.error, 'slot_interval_minutes')) return empty
    throwIfSupabaseError(classResult.error)
  }

  const intervalByClass = new Map<string, number | null>()
  for (const row of classResult.data ?? []) {
    const record = row as Record<string, unknown>
    if (typeof record.id === 'string') {
      intervalByClass.set(record.id, parseSlotInterval(record.slot_interval_minutes))
    }
  }
  return { assignments, intervalByClass }
}

function assignedLessonOnDay(
  childId: string,
  classId: string,
  dateKey: string,
  assignments: Map<string, LessonSlotAssignment[]>,
  intervalByClass: Map<string, number | null>,
): { startTime: string; endTime: string | null } | undefined {
  const match = assignmentForWeekday(assignments.get(lessonKey(childId, classId)), isoWeekdayFromDateKey(dateKey))
  const range = assignedSlotRange(match?.slotStartTime, intervalByClass.get(classId) ?? null)
  return range ? { startTime: range.start, endTime: range.end } : undefined
}

interface DaySubmission {
  id: string | null
  childId: string
  classId: string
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

async function loadSubmissions(classIds: string[], childIds: string[], templateIds: string[]): Promise<DaySubmission[]> {
  if (classIds.length === 0 || childIds.length === 0 || templateIds.length === 0) return []
  const supabase = getSupabaseClient()
  const withSession = await supabase
    .from('form_submissions')
    .select('id, child_id, class_id, template_id, signed_at, answers_json, session_date')
    .in('class_id', classIds)
    .in('child_id', childIds)
    .in('template_id', templateIds)

  const rows = withSession.error && missingSchema(withSession.error, 'session_date')
    ? await supabase
        .from('form_submissions')
        .select('id, child_id, class_id, template_id, signed_at, answers_json')
        .in('class_id', classIds)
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
        classId: record.class_id,
        templateId: record.template_id,
        signedAt: record.signed_at,
        sessionDate: typeof record.session_date === 'string' ? dateOnly(record.session_date) : null,
        answers: parseAnswers(record.answers_json),
      },
    ]
  })
}

function submissionForDay(rows: DaySubmission[], childId: string, classId: string, dateKey: string, timeZone: string) {
  const matches = rows.filter((row) => {
    if (row.childId !== childId || row.classId !== classId) return false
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
  classStart: Date,
  timeZone: string,
): { status: ParentClearanceStatus; clearanceTimeLabel: string | null; reasons: string[] } {
  if (!submission) return { status: 'MISSING', clearanceTimeLabel: null, reasons: [] }
  const parsed = fitnessAnswersFromSnapshots(submission.answers)
  const evaluation = evaluateBudsFitness(parsed, classStart, timeZone)
  const clearanceTimeLabel = evaluation.clearanceAt ? formatClearanceClock(evaluation.clearanceAt, timeZone) : null
  const reasons: string[] = []
  if (parsed.fever) reasons.push('Fever since the last lesson')
  if (parsed.vomiting) reasons.push('Vomiting since the last lesson')
  if (parsed.diarrhea) reasons.push('Diarrhea since the last lesson')
  if (evaluation.status === 'HOLD_DIET') {
    reasons.push(
      clearanceTimeLabel
        ? `Last meal is inside 2 hours of class. Clear for water at ${clearanceTimeLabel}`
        : 'Last meal is inside 2 hours of class',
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

/** Clearance cards for swimmers who have a lesson today in the pool's timezone. */
export async function fetchTodayClearances(enrollments: ClearanceEnrollment[]): Promise<TodayClearance[]> {
  const pairs = enrollments.filter((row) => row.childId && row.classId)
  const classIds = [...new Set(pairs.map((row) => row.classId))]
  const childIds = [...new Set(pairs.map((row) => row.childId))]
  if (classIds.length === 0) return []

  const supabase = getSupabaseClient()
  const { data: classRows, error: classError } = await supabase
    .from('classes')
    .select('id, name, timezone')
    .in('id', classIds)
  throwIfSupabaseError(classError)

  const classById = new Map<string, { name: string; timeZone: string }>()
  for (const row of classRows ?? []) {
    const record = row as Record<string, unknown>
    if (typeof record.id !== 'string') continue
    classById.set(record.id, {
      name: typeof record.name === 'string' ? record.name : 'Class',
      timeZone: typeof record.timezone === 'string' && record.timezone ? record.timezone : POOL_TIMEZONE_API_FALLBACK,
    })
  }

  const [templatesByClass, schedule, assignedMaps] = await Promise.all([
    loadBudsTemplateIds(classIds),
    loadSchedule(classIds),
    loadAssignedLessonMaps(pairs),
  ])
  const templateIds = [...new Set([...templatesByClass.values()].flat())]
  const submissions = await loadSubmissions(classIds, childIds, templateIds)
  const now = new Date()
  const cards: TodayClearance[] = []

  for (const pair of pairs) {
    const swimClass = classById.get(pair.classId)
    const templateId = templatesByClass.get(pair.classId)?.[0]
    if (!swimClass || !templateId) continue
    const sessionDate = formatCalendarDateKey(now, swimClass.timeZone)
    const blockStart = startTimeForDay(pair.classId, sessionDate, schedule.rules, schedule.exceptions)
    if (!blockStart) continue
    const childAssignments = assignedMaps.assignments.get(lessonKey(pair.childId, pair.classId)) ?? []
    const assignedToday = assignedLessonOnDay(
      pair.childId,
      pair.classId,
      sessionDate,
      assignedMaps.assignments,
      assignedMaps.intervalByClass,
    )
    if (childAssignments.length > 0 && !assignedToday) continue
    const block = slotForDay(pair.classId, sessionDate, schedule.rules, schedule.exceptions)
    const lesson = applyAssignedLesson(block ?? { startTime: blockStart, endTime: null }, assignedToday)
    const startTime = lesson.startTime
    const classStart = zonedWallTimeToUtc(sessionDate, startTime, swimClass.timeZone)
    const submission = submissionForDay(submissions, pair.childId, pair.classId, sessionDate, swimClass.timeZone)
    const decision = decideStatus(submission, classStart, swimClass.timeZone)
    cards.push({
      childId: pair.childId,
      swimmerName: pair.swimmerName,
      classId: pair.classId,
      className: swimClass.name,
      templateId,
      timeZone: swimClass.timeZone,
      sessionDate,
      classTimeLabel: formatTime12h(startTime),
      classStartsAt: classStart.toISOString(),
      status: decision.status,
      clearanceTimeLabel: decision.clearanceTimeLabel,
      reasons: decision.reasons,
    })
  }

  return cards
}

export interface ParentClassOutlook {
  childId: string
  classId: string
  className: string
  meetsToday: boolean
  classTimeLabel: string | null
  /** End of today's lesson, such as "2:00 PM", when the schedule has one. */
  classEndLabel: string | null
  classStartsAt: string | null
  templateId: string | null
  status: ParentClearanceStatus | null
  clearanceTimeLabel: string | null
  reasons: string[]
  /** Next meeting after today, such as "Friday 4:00 PM". */
  nextLabel: string | null
  nextStartsAt: string | null
}

function nextMeetingAfterToday(
  classId: string,
  childId: string,
  timeZone: string,
  rules: ScheduleRule[],
  exceptions: ScheduleException[],
  todayKey: string,
  assignments: Map<string, LessonSlotAssignment[]>,
  intervalByClass: Map<string, number | null>,
): { dateKey: string; startTime: string } | null {
  const childAssignments = assignments.get(lessonKey(childId, classId)) ?? []
  let dateKey = todayKey
  for (let step = 0; step < 21; step += 1) {
    dateKey = addCalendarDays(dateKey, 1, timeZone)
    const blockStart = startTimeForDay(classId, dateKey, rules, exceptions)
    if (!blockStart) continue
    const assigned = childAssignments.length > 0 ? assignedLessonOnDay(childId, classId, dateKey, assignments, intervalByClass) : undefined
    if (childAssignments.length > 0 && !assigned) continue
    const block = slotForDay(classId, dateKey, rules, exceptions)
    return { dateKey, startTime: applyAssignedLesson(block ?? { startTime: blockStart, endTime: null }, assigned).startTime }
  }
  return null
}

/** Today's lesson, when the pool calendar has one, plus the next meeting for other days. */
export async function fetchParentClassOutlook(enrollments: ClearanceEnrollment[]): Promise<ParentClassOutlook[]> {
  const pairs = enrollments.filter((row) => row.childId && row.classId)
  const classIds = [...new Set(pairs.map((row) => row.classId))]
  const childIds = [...new Set(pairs.map((row) => row.childId))]
  if (classIds.length === 0) return []

  const supabase = getSupabaseClient()
  const { data: classRows, error: classError } = await supabase
    .from('classes')
    .select('id, name, timezone')
    .in('id', classIds)
  throwIfSupabaseError(classError)

  const classById = new Map<string, { name: string; timeZone: string }>()
  for (const row of classRows ?? []) {
    const record = row as Record<string, unknown>
    if (typeof record.id !== 'string') continue
    classById.set(record.id, {
      name: typeof record.name === 'string' ? record.name : 'Class',
      timeZone: typeof record.timezone === 'string' && record.timezone ? record.timezone : POOL_TIMEZONE_API_FALLBACK,
    })
  }

  const [templatesByClass, schedule, assignedMaps] = await Promise.all([
    loadBudsTemplateIds(classIds),
    loadSchedule(classIds),
    loadAssignedLessonMaps(pairs),
  ])
  const templateIds = [...new Set([...templatesByClass.values()].flat())]
  const submissions = await loadSubmissions(classIds, childIds, templateIds)
  const now = new Date()
  const outlook: ParentClassOutlook[] = []

  for (const pair of pairs) {
    const swimClass = classById.get(pair.classId)
    if (!swimClass) continue
    const sessionDate = formatCalendarDateKey(now, swimClass.timeZone)
    const slot = slotForDay(pair.classId, sessionDate, schedule.rules, schedule.exceptions)
    const childAssignments = assignedMaps.assignments.get(lessonKey(pair.childId, pair.classId)) ?? []
    const assignedLesson = assignedLessonOnDay(
      pair.childId,
      pair.classId,
      sessionDate,
      assignedMaps.assignments,
      assignedMaps.intervalByClass,
    )
    const templateId = templatesByClass.get(pair.classId)?.[0] ?? null
    if (slot && (childAssignments.length === 0 || assignedLesson)) {
      const { startTime, endTime } = applyAssignedLesson(slot, assignedLesson)
      const classStart = zonedWallTimeToUtc(sessionDate, startTime, swimClass.timeZone)
      const decision = templateId
        ? decideStatus(
            submissionForDay(submissions, pair.childId, pair.classId, sessionDate, swimClass.timeZone),
            classStart,
            swimClass.timeZone,
          )
        : null
      outlook.push({
        childId: pair.childId,
        classId: pair.classId,
        className: swimClass.name,
        meetsToday: true,
        classTimeLabel: formatTime12h(startTime),
        classEndLabel: endTime ? formatTime12h(endTime) : null,
        classStartsAt: classStart.toISOString(),
        templateId,
        status: decision?.status ?? null,
        clearanceTimeLabel: decision?.clearanceTimeLabel ?? null,
        reasons: decision?.reasons ?? [],
        nextLabel: null,
        nextStartsAt: null,
      })
      continue
    }

    const upcoming = nextMeetingAfterToday(
      pair.classId,
      pair.childId,
      swimClass.timeZone,
      schedule.rules,
      schedule.exceptions,
      sessionDate,
      assignedMaps.assignments,
      assignedMaps.intervalByClass,
    )
    outlook.push({
      childId: pair.childId,
      classId: pair.classId,
      className: swimClass.name,
      meetsToday: false,
      classTimeLabel: null,
      classEndLabel: null,
      classStartsAt: null,
      templateId,
      status: null,
      clearanceTimeLabel: null,
      reasons: [],
      nextLabel: upcoming
        ? `${calendarWeekdayLong(upcoming.dateKey, swimClass.timeZone)} ${formatTime12h(upcoming.startTime)}`
        : null,
      nextStartsAt: upcoming
        ? zonedWallTimeToUtc(upcoming.dateKey, upcoming.startTime, swimClass.timeZone).toISOString()
        : null,
    })
  }

  return outlook
}

/** Color-coded fitness for every enrolled swimmer on a deck date. */
export async function fetchDeckFitness(input: {
  classId: string
  childIds: string[]
  dateKey: string
  timeZone: string
  startTime: string | null
}): Promise<Map<string, DeckFitness>> {
  const result = new Map<string, DeckFitness>()
  const childIds = [...new Set(input.childIds.filter(Boolean))]
  if (childIds.length === 0) return result

  const templatesByClass = await loadBudsTemplateIds([input.classId])
  const templateIds = templatesByClass.get(input.classId) ?? []
  if (templateIds.length === 0) return result

  const schedule = await loadSchedule([input.classId])
  const scheduledBlock = slotForDay(input.classId, input.dateKey, schedule.rules, schedule.exceptions)
  let blockStart = input.startTime ?? scheduledBlock?.startTime
  if (!blockStart) return result

  const assignedMaps = await loadAssignedLessonMaps(
    childIds.map((childId) => ({ childId, classId: input.classId })),
  )
  const submissions = await loadSubmissions([input.classId], childIds, templateIds)

  for (const childId of childIds) {
    const block = scheduledBlock && input.startTime ? { ...scheduledBlock, startTime: input.startTime } : scheduledBlock
    const lesson = applyAssignedLesson(
      block ?? { startTime: blockStart, endTime: null },
      assignedLessonOnDay(
        childId,
        input.classId,
        input.dateKey,
        assignedMaps.assignments,
        assignedMaps.intervalByClass,
      ),
    )
    const classStart = zonedWallTimeToUtc(input.dateKey, lesson.startTime, input.timeZone)
    const submission = submissionForDay(submissions, childId, input.classId, input.dateKey, input.timeZone)
    const decision = decideStatus(submission, classStart, input.timeZone)
    result.set(childId, {
      childId,
      status: decision.status,
      detail: decision.reasons[0] ?? null,
      submissionId: decision.status === 'MISSING' ? null : submission?.id ?? null,
    })
  }

  return result
}
