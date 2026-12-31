import { formatAppError, throwIfSupabaseError } from '../errors'
import { evaluateBudsFitness } from '../budsFitness'
import { ISR_BUDS_CATEGORY } from '../formQuestions'
import { getSupabaseClient } from '../supabase'
import type { AnswerSnapshot } from '../../types/questionnaire'
import { zonedWallTimeToUtc } from '../timeZone/zonedTime'
import { formatCalendarDateKey, isCalendarDateKey } from '../timeZone/calendar'
import { readCalendarRows } from './instructorCalendar'

export interface AgendaSwimmerSummary {
  childId: string
  firstName: string
  lastName: string
  hasMedicalFlag: boolean
  hasFormAlert: boolean
  /** Signed today's BUDS and the fitness check reported a problem. */
  hasHealthAlert: boolean
  budsRequired: boolean
  budsMissing: boolean
  waiverMissing: boolean
  budsSubmissionId: string | null
  enrollmentStatus: 'active' | 'pending' | 'inactive'
  slotStartTime: string | null
}

export interface AgendaSession {
  scheduleRuleId: string
  /** A moved Session is its own row, so one rule can appear more than once a day. */
  moved: boolean
  baseDate: string | null
  courseId: string
  courseName: string
  courseCode: string
  timezone: string
  location: string | null
  locationDetail: string | null
  startTime: string
  endTime: string
  seasonStart: string | null
  seasonEnd: string | null
  recurringDaysLabel: string | null
  durationMinutes: number | null
  slotIntervalMinutes: number | null
  /** At least one active form template is assigned to this course. */
  formsAssigned: boolean
  swimmers: AgendaSwimmerSummary[]
}

export interface InstructorAgenda {
  date: string
  sessions: AgendaSession[]
}

function parseAgendaSwimmer(raw: unknown): AgendaSwimmerSummary | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  if (typeof row.child_id !== 'string' || typeof row.first_name !== 'string') return null
  const statusRaw = row.enrollment_status
  const enrollmentStatus =
    statusRaw === 'pending' || statusRaw === 'inactive' || statusRaw === 'active'
      ? statusRaw
      : 'active'

  return {
    childId: row.child_id,
    firstName: row.first_name,
    lastName: typeof row.last_name === 'string' ? row.last_name : '',
    hasMedicalFlag: row.has_medical_flag === true,
    hasFormAlert: row.has_form_alert === true,
    hasHealthAlert: false,
    budsRequired: false, budsMissing: false, waiverMissing: false, budsSubmissionId: null,
    enrollmentStatus,
    slotStartTime: typeof row.slot_start_time === 'string' ? row.slot_start_time : null,
  }
}

function parseAgendaSession(raw: unknown): AgendaSession | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  if (
    typeof row.schedule_rule_id !== 'string' ||
    typeof row.class_id !== 'string' ||
    typeof row.class_name !== 'string' ||
    typeof row.start_time !== 'string' ||
    typeof row.end_time !== 'string'
  ) {
    return null
  }

  const swimmersRaw = row.swimmers
  const swimmers: AgendaSwimmerSummary[] = []
  if (Array.isArray(swimmersRaw)) {
    for (const entry of swimmersRaw) {
      const parsed = parseAgendaSwimmer(entry)
      if (parsed) swimmers.push(parsed)
    }
  }

  return {
    scheduleRuleId: row.schedule_rule_id,
    moved: row.moved === true,
    baseDate: typeof row.base_date === 'string' ? row.base_date : null,
    courseId: row.class_id,
    courseName: row.class_name,
    courseCode: typeof row.class_code === 'string' ? row.class_code : '',
    timezone: typeof row.timezone === 'string' ? row.timezone : 'UTC',
    location: typeof row.location === 'string' ? row.location : null,
    locationDetail: typeof row.location_detail === 'string' ? row.location_detail : null,
    startTime: row.start_time,
    endTime: row.end_time,
    seasonStart: typeof row.season_start === 'string' ? row.season_start : null,
    seasonEnd: typeof row.season_end === 'string' ? row.season_end : null,
    recurringDaysLabel:
      typeof row.recurring_days_label === 'string' ? row.recurring_days_label : null,
    durationMinutes: typeof row.duration_minutes === 'number' ? row.duration_minutes : null,
    slotIntervalMinutes: typeof row.slot_interval_minutes === 'number' ? row.slot_interval_minutes : null,
    formsAssigned: false,
    swimmers,
  }
}

function parseAgendaPayload(data: unknown, fallbackDate: string): InstructorAgenda {
  if (!data || typeof data !== 'object') {
    return { date: fallbackDate, sessions: [] }
  }
  const row = data as Record<string, unknown>
  const date = typeof row.date === 'string' ? row.date : fallbackDate
  const sessions: AgendaSession[] = []
  if (Array.isArray(row.sessions)) {
    for (const entry of row.sessions) {
      const parsed = parseAgendaSession(entry)
      if (parsed) sessions.push(parsed)
    }
  }
  return { date, sessions }
}

function parseAnswerSnapshots(value: unknown): AnswerSnapshot[] {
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

function dateOnly(value: unknown): string | null {
  if (typeof value !== 'string' || value.length < 10) return null
  return value.slice(0, 10)
}

/**
 * The agenda RPC marks a form alert from enrollment status. Parents see an
 * unsigned course form, including today's daily BUDS check-in. Recompute from
 * assigned templates and submissions so both views agree.
 */
async function applySignedFormAlerts(agenda: InstructorAgenda): Promise<InstructorAgenda> {
  const courseIds = [...new Set(agenda.sessions.map((session) => session.courseId))]
  const childIds = [...new Set(agenda.sessions.flatMap((session) => session.swimmers.map((swimmer) => swimmer.childId)))]
  if (courseIds.length === 0 || childIds.length === 0) return agenda

  const supabase = getSupabaseClient()
  const [linksResult, bankResult, submissionsResult] = await Promise.all([
    supabase
      .from('class_forms')
      .select('class_id, template_id, is_mandatory_for_enrollment, form_templates(is_active, form_template_questions(question_id))')
      .in('class_id', courseIds),
    supabase.from('question_bank').select('id').eq('category', ISR_BUDS_CATEGORY),
    readCalendarRows((from, to) => supabase
      .from('form_submissions')
      .select('id, child_id, class_id, template_id, session_date, signed_at, answers_json')
      .in('class_id', courseIds)
      .in('child_id', childIds)
      .or(`session_date.is.null,session_date.eq.${agenda.date}`)
      .order('id').range(from, to)),
  ])
  throwIfSupabaseError(linksResult.error)
  throwIfSupabaseError(bankResult.error)

  const budsQuestionIds = new Set<string>()
  for (const row of bankResult.data ?? []) {
    const id = (row as { id?: unknown }).id
    if (typeof id === 'string') budsQuestionIds.add(id)
  }

  const requiredByCourse = new Map<string, Array<{ templateId: string; daily: boolean }>>()
  for (const row of linksResult.data ?? []) {
    const record = row as Record<string, unknown>
    if (typeof record.class_id !== 'string' || typeof record.template_id !== 'string') continue
    const template = Array.isArray(record.form_templates) ? record.form_templates[0] : record.form_templates
    if (!template || typeof template !== 'object') continue
    if ((template as { is_active?: unknown }).is_active === false) continue
    const questions = (template as { form_template_questions?: unknown }).form_template_questions
    const daily =
      Array.isArray(questions) &&
      questions.some((link) => {
        const questionId = (link as { question_id?: unknown }).question_id
        return typeof questionId === 'string' && budsQuestionIds.has(questionId)
      })
    if (!daily && record.is_mandatory_for_enrollment !== true) continue
    const list = requiredByCourse.get(record.class_id) ?? []
    list.push({ templateId: record.template_id, daily })
    requiredByCourse.set(record.class_id, list)
  }

  const signed = new Set<string>()
  const answersByDay = new Map<string, AnswerSnapshot[]>()
  const submissionsByKey = new Map<string, string>()
  for (const row of submissionsResult) {
    const record = row as Record<string, unknown>
    if (
      typeof record.child_id !== 'string' ||
      typeof record.class_id !== 'string' ||
      typeof record.template_id !== 'string'
    ) {
      continue
    }
    const daily = requiredByCourse.get(record.class_id)?.some(form => form.templateId === record.template_id && form.daily)
    const courseZone = agenda.sessions.find(session => session.courseId === record.class_id)?.timezone
    const signedAt = typeof record.signed_at === 'string' ? new Date(record.signed_at) : null
    const day = dateOnly(record.session_date) ?? (daily && courseZone && signedAt && !Number.isNaN(signedAt.getTime()) ? formatCalendarDateKey(signedAt, courseZone) : '')
    const key = `${record.child_id}:${record.class_id}:${record.template_id}:${day}`
    signed.add(key)
    if (typeof record.id === 'string') submissionsByKey.set(key, record.id)
    if (day) answersByDay.set(key, parseAnswerSnapshots(record.answers_json))
  }

  return {
    ...agenda,
    sessions: agenda.sessions.map((session) => ({
      ...session,
      formsAssigned: (requiredByCourse.get(session.courseId) ?? []).length > 0,
      swimmers: session.swimmers.map((swimmer) => {
        const required = requiredByCourse.get(session.courseId) ?? []
        const missing = required.some((form) => {
          const day = form.daily ? agenda.date : ''
          return !signed.has(`${swimmer.childId}:${session.courseId}:${form.templateId}:${day}`)
        })
        let budsSubmissionId: string | null = null
        const healthAlert = required.some((form) => {
          if (!form.daily) return false
          const answers = answersByDay.get(
            `${swimmer.childId}:${session.courseId}:${form.templateId}:${agenda.date}`,
          )
          if (!answers) return false
          const start = swimmer.slotStartTime ?? session.startTime
          const sessionStart = zonedWallTimeToUtc(agenda.date, start, session.timezone)
          const status = evaluateBudsFitness(answers, sessionStart, session.timezone).status
          if (status !== 'CLEARED') budsSubmissionId = submissionsByKey.get(`${swimmer.childId}:${session.courseId}:${form.templateId}:${agenda.date}`) ?? null
          return status !== 'CLEARED'
        })
        const unsigned = (daily: boolean) => required.some(form => form.daily === daily && !signed.has(`${swimmer.childId}:${session.courseId}:${form.templateId}:${daily ? agenda.date : ''}`))
        return { ...swimmer, hasFormAlert: missing, hasHealthAlert: healthAlert, budsRequired: required.some(form => form.daily), budsMissing: unsigned(true), waiverMissing: unsigned(false), budsSubmissionId }
      }),
    })),
  }
}

export async function fetchInstructorAgenda(agendaDate: string): Promise<InstructorAgenda> {
  if (!isCalendarDateKey(agendaDate)) throw new Error('Choose a valid agenda date.')
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('get_instructor_agenda', {
    p_date: agendaDate,
  })

  if (error) throw new Error(formatAppError(error))
  return applySignedFormAlerts(parseAgendaPayload(data, agendaDate))
}
