import { fetchDeckFitness, type DeckFitness } from './budsClearance'
import { fetchParentCourseForms } from './forms'
import { fetchProgressLogsForChild, type ProgressLog } from './progressLogs'
import { fitnessAnswersFromSnapshots } from '../budsFitness'
import { formatTime12h, parentEnrollmentTimeLabel } from '../courseSchedule'
import { fetchSlotAssignments } from './courseSlots'
import { ISR_BUDS_CATEGORY } from '../formQuestions'
import { throwIfSupabaseError } from '../errors'
import { getSupabaseClient } from '../supabase'
import { formatCalendarDateKey } from '../timeZone/calendar'
import type { AnswerSnapshot, FormInputType } from '../../types/questionnaire'
import { getChildPhotoUrl } from './children'
import { fetchStudentFamilies } from './families'
import type { StudentFamily } from './instructorSwimmers'

export interface InstructorStudentCourse {
  courseId: string
  name: string
  schedule: string | null
  location: string | null
  timeZone: string
}

export interface InstructorStudentProfile {
  childId: string
  firstName: string
  lastName: string
  dateOfBirth: string | null
  notes: string
  parentName: string
  families: StudentFamily[]
  parentPhone: string | null
  courses: InstructorStudentCourse[]
  avatarUrl: string | null
}

export interface InstructorHealthDay {
  date: string
  sleepHours: number | null
  mealLabel: string | null
  illness: string | null
  signedAt: string | null
  submissionId: string
}

export interface InstructorWaiverItem {
  key: string
  title: string
  courseName: string | null
  signed: boolean
  signedAt: string | null
  submissionId: string | null
}

export interface InstructorStudentRecord {
  profile: InstructorStudentProfile | null
  logs: ProgressLog[]
  cheerCounts: Map<string, number>
  todayFitness: DeckFitness | null
  healthDays: InstructorHealthDay[]
  waivers: InstructorWaiverItem[]
}

function asAnswers(value: unknown): AnswerSnapshot[] {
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

function illnessLabel(fever: boolean, vomiting: boolean, diarrhea: boolean): string | null {
  const flags = [
    fever ? 'Fever' : null,
    vomiting ? 'Vomiting' : null,
    diarrhea ? 'Diarrhea' : null,
  ].filter(Boolean)
  return flags.length > 0 ? flags.join(', ') : null
}

function worstFitness(rows: DeckFitness[]): DeckFitness | null {
  const rank: Record<DeckFitness['status'], number> = {
    NOT_FIT: 0,
    MISSING: 1,
    HOLD_DIET: 2,
    FLAGGED_CAUTION: 3,
    CLEARED: 4,
  }
  return rows.reduce<DeckFitness | null>((best, row) => {
    if (!best || rank[row.status] < rank[best.status]) return row
    return best
  }, null)
}

export async function fetchInstructorStudent(childId: string): Promise<InstructorStudentRecord> {
  const supabase = getSupabaseClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  throwIfSupabaseError(authError)
  if (!user) throw new Error('You must be signed in.')

  const [{ data: links, error: linksError }, { data: child, error: childError }] = await Promise.all([
    supabase.from('child_instructor_relationships').select('class_id, slot_start_time, dated_only')
      .eq('instructor_id', user.id).eq('child_id', childId).eq('status', 'active'),
    supabase.from('children').select('id, first_name, last_name, date_of_birth, notes, avatar_path')
      .eq('id', childId).maybeSingle(),
  ])
  throwIfSupabaseError(linksError)
  throwIfSupabaseError(childError)

  const courseIds = [...new Set((links ?? []).map((row) => row.class_id).filter((id): id is string => Boolean(id)))]
  if (!child || !(links ?? []).length) {
    return { profile: null, logs: [], cheerCounts: new Map(), todayFitness: null, healthDays: [], waivers: [] }
  }

  const families = await fetchStudentFamilies([childId])
  const parentId = families[0]?.parent_id
  const [assignmentsByCourse, parentResult, courseResult] = await Promise.all([
    fetchSlotAssignments(courseIds, [childId]),
    parentId ? supabase.from('profiles').select('full_name, phone').eq('id', parentId).maybeSingle() : null,
    courseIds.length > 0
      ? supabase.from('classes').select('id, name, location, schedule_details, timezone, slot_interval_minutes').in('id', courseIds)
      : null,
  ])

  let parentName = 'Parent'
  let parentPhone: string | null = null
  if (parentResult) {
    const { data: parent, error: profileError } = parentResult
    throwIfSupabaseError(profileError)
    if (parent?.full_name?.trim()) parentName = parent.full_name.trim()
    parentPhone = parent?.phone?.trim() || null
  }

  const courses: InstructorStudentCourse[] = []
  if (courseResult) {
    const { data: courseRows, error: courseError } = courseResult
    throwIfSupabaseError(courseError)
    for (const row of courseRows ?? []) {
      courses.push({
        courseId: row.id,
        name: row.name,
        schedule: parentEnrollmentTimeLabel({
          scheduleDetails: row.schedule_details,
          slotAssignments: assignmentsByCourse.get(`${childId}:${row.id}`) ?? [],
          slotIntervalMinutes: typeof row.slot_interval_minutes === 'number' ? row.slot_interval_minutes : null,
          datedOnly: links?.some(link => link.class_id === row.id && link.dated_only),
        }),
        location: row.location,
        timeZone: row.timezone || 'UTC',
      })
    }
  }

  const [logs, formsByKey, budsQuestionIds] = await Promise.all([
    fetchProgressLogsForChild(childId),
    courseIds.length > 0
      ? fetchParentCourseForms(courseIds.map((courseId) => ({ childId, courseId })))
      : Promise.resolve(new Map()),
    supabase.from('question_bank').select('id').eq('category', ISR_BUDS_CATEGORY),
  ])
  throwIfSupabaseError(budsQuestionIds.error)

  const questionIds = (budsQuestionIds.data ?? []).map((row) => row.id)
  const budsTemplateIds = new Set<string>()
  if (questionIds.length > 0) {
    const { data: linksRows, error: templateError } = await supabase
      .from('form_template_questions')
      .select('template_id')
      .in('question_id', questionIds)
    throwIfSupabaseError(templateError)
    for (const row of linksRows ?? []) budsTemplateIds.add(row.template_id)
  }

  const submissions = await supabase
    .from('form_submissions')
    .select('id, class_id, template_id, signed_at, session_date, answers_json')
    .eq('child_id', childId)
    .order('signed_at', { ascending: false })
  throwIfSupabaseError(submissions.error)

  const courseNameById = new Map(courses.map((row) => [row.courseId, row.name]))
  const waivers: InstructorWaiverItem[] = []
  const seenWaiver = new Set<string>()
  for (const forms of formsByKey.values()) {
    for (const form of forms) {
      if (budsTemplateIds.has(form.templateId)) continue
      const key = `${form.courseId}:${form.templateId}`
      if (seenWaiver.has(key)) continue
      seenWaiver.add(key)
      const signedRow = (submissions.data ?? []).find(
        (row) => row.class_id === form.courseId && row.template_id === form.templateId && !row.session_date,
      )
      waivers.push({
        key,
        title: form.title,
        courseName: courseNameById.get(form.courseId) ?? null,
        signed: Boolean(signedRow) || form.signed,
        signedAt: signedRow?.signed_at ?? null,
        submissionId: signedRow?.id ?? null,
      })
    }
  }

  const healthByDate = new Map<string, InstructorHealthDay>()
  // Rows are newest first; keep the latest check-in when a swimmer signed for two classes that day.
  for (const row of submissions.data ?? []) {
    if (!row.session_date || healthByDate.has(row.session_date)) continue
    const answers = fitnessAnswersFromSnapshots(asAnswers(row.answers_json))
    healthByDate.set(row.session_date, {
      date: row.session_date,
      sleepHours: answers.sleepHours,
      mealLabel: answers.lastMealTime ? formatTime12h(answers.lastMealTime) : null,
      illness: illnessLabel(answers.fever, answers.vomiting, answers.diarrhea),
      signedAt: row.signed_at,
      submissionId: row.id,
    })
  }
  const healthDays = [...healthByDate.values()].sort((a, b) => b.date.localeCompare(a.date))

  const fitnessRows: DeckFitness[] = []
  await Promise.all(
    courses.map(async (swimCourse) => {
      const dateKey = formatCalendarDateKey(new Date(), swimCourse.timeZone)
      const map = await fetchDeckFitness({
        courseId: swimCourse.courseId,
        childIds: [childId],
        dateKey,
        timeZone: swimCourse.timeZone,
        startTime: null,
      })
      const fitness = map.get(childId)
      if (fitness) fitnessRows.push(fitness)
    }),
  )

  const cheerCounts = new Map<string, number>()
  if (logs.length > 0) {
    const { data: cheers, error: cheerError } = await supabase
      .from('progress_log_cheers')
      .select('progress_log_id')
      .in(
        'progress_log_id',
        logs.map((log) => log.id),
      )
    throwIfSupabaseError(cheerError)
    for (const cheer of cheers ?? []) {
      cheerCounts.set(cheer.progress_log_id, (cheerCounts.get(cheer.progress_log_id) ?? 0) + 1)
    }
  }

  return {
    profile: {
      childId,
      firstName: child.first_name,
      lastName: child.last_name,
      dateOfBirth: child.date_of_birth,
      notes: child.notes?.trim() ?? '',
      parentName,
      families: families.map(row => ({ id: row.parent_id, name: row.name ?? 'Parent' })),
      parentPhone,
      courses,
      avatarUrl: await getChildPhotoUrl(child.avatar_path),
    },
    logs,
    cheerCounts,
    todayFitness: worstFitness(fitnessRows),
    healthDays,
    waivers,
  }
}
