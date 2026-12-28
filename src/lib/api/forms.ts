import { validatedUpload, rasterFile } from './validatedUpload'
import { withFitnessIntakeQuestions } from '../budsFitness'
import { formatAppError, throwIfSupabaseError } from '../errors'
import { groupBudsAnswers, ISR_BUDS_CATEGORY } from '../formQuestions'
import { getSupabaseClient } from '../supabase'
import { formatCalendarDateKey } from '../timeZone/calendar'
import { POOL_TIMEZONE_API_FALLBACK } from '../timeZone/pool'
import type {
  AnswerSnapshot,
  ChildBudsEntry,
  CourseBudsDay,
  CourseForm,
  FormInputType,
  FormSubmissionReview,
  FormTemplateDetail,
  FormTemplateQuestion,
  FormTemplateSummary,
  ParentCourseForm,
  ParentQuestionnaire,
  QuestionBankItem,
  SaveFormTemplateInput,
} from '../../types/questionnaire'

const INPUT_TYPES = new Set<FormInputType>(['text', 'textarea', 'yes_no', 'select'])
const FORM_LOGO_BUCKET = 'instructor-branding'

function isMissingBuilderColumn(error: { code?: string; message?: string }): boolean {
  return error.code === '42703' || error.code === 'PGRST204'
    || /display_label|placeholder_text|textarea_rows|logo_path/i.test(error.message ?? '')
}

function signedFormLogoUrl(path: string | null): Promise<string | null> {
  if (!path) return Promise.resolve(null)
  return getSupabaseClient().storage.from(FORM_LOGO_BUCKET).createSignedUrl(path, 60 * 60)
    .then(({ data, error }) => error ? null : data?.signedUrl ?? null)
}

function asInputType(value: unknown): FormInputType | null {
  return typeof value === 'string' && INPUT_TYPES.has(value as FormInputType)
    ? (value as FormInputType)
    : null
}

function parseQuestion(row: Record<string, unknown>): QuestionBankItem | null {
  const inputType = asInputType(row.input_type)
  if (
    typeof row.id !== 'string' ||
    typeof row.category !== 'string' ||
    typeof row.question_text !== 'string' ||
    typeof row.created_at !== 'string' ||
    !inputType
  ) {
    return null
  }
  return {
    id: row.id,
    instructorId: typeof row.instructor_id === 'string' ? row.instructor_id : null,
    category: row.category,
    questionText: row.question_text,
    inputType,
    options: parseQuestionOptions(row.options),
    bankOrder: typeof row.bank_order === 'number' ? row.bank_order : null,
    requiredByDefault: row.required_by_default !== false,
    createdAt: row.created_at,
  }
}

export async function fetchQuestionBank(): Promise<QuestionBankItem[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('question_bank')
    .select('id, instructor_id, category, question_text, input_type, options, bank_order, required_by_default, created_at')
    .order('category', { ascending: true })
    .order('question_text', { ascending: true })

  throwIfSupabaseError(error)
  return (data ?? [])
    .map((row) => parseQuestion(row as Record<string, unknown>))
    .filter((row): row is QuestionBankItem => row !== null)
}

export function parseQuestionOptions(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (typeof item === 'string' && item.trim()) return [item.trim()]
    if (item && typeof item === 'object' && 'label' in item) {
      const label = (item as { label?: unknown }).label
      if (typeof label === 'string' && label.trim()) return [label.trim()]
    }
    return []
  })
}

export async function createCustomQuestion(input: {
  instructorId: string
  category: string
  questionText: string
  inputType: FormInputType
  options?: string[]
}): Promise<QuestionBankItem> {
  const category = input.category.trim()
  const questionText = input.questionText.trim()
  const options = (input.options ?? []).map((option) => option.trim()).filter(Boolean)
  if (!category) throw new Error('Category is required.')
  if (!questionText) throw new Error('Question text is required.')
  if (input.inputType === 'select' && options.length === 0) {
    throw new Error('Add at least one dropdown option.')
  }

  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('question_bank')
    .insert({
      instructor_id: input.instructorId,
      category,
      question_text: questionText,
      input_type: input.inputType,
      options: input.inputType === 'select' ? options : null,
    })
    .select('id, instructor_id, category, question_text, input_type, options, bank_order, required_by_default, created_at')
    .single()

  throwIfSupabaseError(error)
  const parsed = data ? parseQuestion(data as Record<string, unknown>) : null
  if (!parsed) throw new Error('Could not save that question.')
  return parsed
}

export async function fetchFormTemplateSummaries(): Promise<FormTemplateSummary[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('form_templates')
    .select('id, title, description, is_active, created_at, form_template_questions(id), class_forms(class_id)')
    .order('created_at', { ascending: false })

  throwIfSupabaseError(error)
  return (data ?? []).flatMap((row) => {
    const record = row as Record<string, unknown>
    if (typeof record.id !== 'string' || typeof record.title !== 'string') return []
    const questions = Array.isArray(record.form_template_questions) ? record.form_template_questions : []
    const courses = Array.isArray(record.class_forms) ? record.class_forms : []
    return [
      {
        id: record.id,
        title: record.title,
        description: typeof record.description === 'string' ? record.description : null,
        isActive: record.is_active !== false,
        createdAt: typeof record.created_at === 'string' ? record.created_at : '',
        questionCount: questions.length,
        courseCount: courses.length,
        courseIds: courses.flatMap((item) => {
          const courseId = (item as Record<string, unknown>).class_id
          return typeof courseId === 'string' ? [courseId] : []
        }),
      },
    ]
  })
}

export async function fetchFormTemplate(templateId: string): Promise<FormTemplateDetail | null> {
  const supabase = getSupabaseClient()
  const readTemplate = (workspaceFields: boolean) => supabase
    .from('form_templates')
    .select(workspaceFields
      ? 'id, title, description, is_active, created_at, logo_path, form_template_questions(question_id, sort_order, is_required, display_label, placeholder_text, textarea_rows), class_forms(class_id, is_mandatory_for_enrollment)'
      : 'id, title, description, is_active, created_at, form_template_questions(question_id, sort_order, is_required), class_forms(class_id, is_mandatory_for_enrollment)')
    .eq('id', templateId)
    .maybeSingle()
  let { data, error } = await readTemplate(true)
  if (error && isMissingBuilderColumn(error)) ({ data, error } = await readTemplate(false))

  throwIfSupabaseError(error)
  if (!data) return null

  const record = data as unknown as Record<string, unknown>
  if (typeof record.id !== 'string' || typeof record.title !== 'string') return null

  const questions = (Array.isArray(record.form_template_questions) ? record.form_template_questions : [])
    .flatMap((item) => {
      const row = item as Record<string, unknown>
      if (typeof row.question_id !== 'string') return []
      return [
        {
          questionId: row.question_id,
          sortOrder: typeof row.sort_order === 'number' ? row.sort_order : 0,
          isRequired: row.is_required !== false,
          displayLabel: typeof row.display_label === 'string' ? row.display_label : undefined,
          placeholder: typeof row.placeholder_text === 'string' ? row.placeholder_text : '',
          textareaRows: typeof row.textarea_rows === 'number' ? row.textarea_rows : 4,
        },
      ]
    })
    .sort((a, b) => a.sortOrder - b.sortOrder)

  const courseLinks = (Array.isArray(record.class_forms) ? record.class_forms : []).flatMap((item) => {
    const row = item as Record<string, unknown>
    if (typeof row.class_id !== 'string') return []
    return [
      {
        courseId: row.class_id,
        isMandatoryForEnrollment: row.is_mandatory_for_enrollment === true,
      },
    ]
  })

  const logoPath = typeof record.logo_path === 'string' ? record.logo_path : null
  return {
    id: record.id,
    title: record.title,
    description: typeof record.description === 'string' ? record.description : null,
    isActive: record.is_active !== false,
    createdAt: typeof record.created_at === 'string' ? record.created_at : '',
    logoPath,
    logoUrl: await signedFormLogoUrl(logoPath),
    questions,
    courseLinks,
  }
}

export async function saveFormTemplate(input: SaveFormTemplateInput): Promise<string> {
  const title = input.title.trim()
  if (!title) throw new Error('Title is required.')

  const supabase = getSupabaseClient()
  const [templateSchema, questionSchema] = await Promise.all([
    supabase.from('form_templates').select('logo_path').limit(0),
    supabase.from('form_template_questions').select('display_label, placeholder_text, textarea_rows').limit(0),
  ])
  const missingSchema = [templateSchema.error, questionSchema.error].find((schemaError) =>
    schemaError && isMissingBuilderColumn(schemaError),
  )
  if (missingSchema) throw new Error('These form settings can’t be saved yet. Try again later.')
  throwIfSupabaseError(templateSchema.error)
  throwIfSupabaseError(questionSchema.error)
  let oldLogoPath: string | null = null
  if (input.templateId) {
    const { data: previous, error: previousError } = await supabase.from('form_templates')
      .select('logo_path').eq('id', input.templateId).maybeSingle()
    throwIfSupabaseError(previousError)
    oldLogoPath = typeof previous?.logo_path === 'string' ? previous.logo_path : null
  }
  const { data, error } = await supabase.rpc('save_form_template', {
    p_template_id: input.templateId,
    p_title: title,
    p_description: input.description.trim() || null,
    p_is_active: input.isActive,
    p_questions: input.questions.map((question) => ({
      question_id: question.questionId,
      is_required: question.isRequired,
    })),
    p_class_links: input.courseLinks.map((link) => ({
      class_id: link.courseId,
      is_mandatory_for_enrollment: link.isMandatoryForEnrollment,
    })),
  })

  if (error) throw new Error(formatAppError(error))
  if (typeof data !== 'string' || !data) {
    throw new Error('Could not save this questionnaire.')
  }
  const templateId = data
  if (input.questions.length) {
    const { error: questionError } = await supabase.from('form_template_questions').upsert(
      input.questions.map((question) => ({
        template_id: templateId,
        question_id: question.questionId,
        is_required: question.isRequired,
        sort_order: input.questions.findIndex((row) => row.questionId === question.questionId),
        display_label: question.displayLabel?.trim() || null,
        placeholder_text: question.placeholder?.trim() ?? '',
        textarea_rows: Math.min(10, Math.max(3, question.textareaRows ?? 4)),
      })),
      { onConflict: 'template_id,question_id' },
    )
    throwIfSupabaseError(questionError)
  }
  const { error: logoError } = await supabase.from('form_templates')
    .update({ logo_path: input.logoPath ?? null })
    .eq('id', templateId)
  throwIfSupabaseError(logoError)
  if (oldLogoPath && oldLogoPath !== (input.logoPath ?? null)) {
    const { error: cleanupError } = await supabase.storage.from(FORM_LOGO_BUCKET).remove([oldLogoPath])
    if (cleanupError) throw new Error(formatAppError(cleanupError))
  }
  return templateId
}

export async function uploadFormLogo(instructorId: string, file: File): Promise<{ path: string; url: string }> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Choose a PNG, JPG or WebP logo.')
  if (!file.size || file.size > 2 * 1024 * 1024) throw new Error('Choose a nonempty logo smaller than 2 MB.')
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const valid = file.type === 'image/png'
    ? bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71
    : file.type === 'image/jpeg'
      ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
      : new TextDecoder().decode(bytes.slice(0, 4)) === 'RIFF' && new TextDecoder().decode(bytes.slice(8, 12)) === 'WEBP'
  if (!valid) throw new Error('The logo contents do not match its file type.')
  file = await rasterFile(file)
  const extension = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1] || 'png'
  const path = `${instructorId}/forms/${crypto.randomUUID()}.${extension}`
  const { error } = await validatedUpload(FORM_LOGO_BUCKET, path, file)
  if (error) throw new Error(formatAppError(error))
  const url = await signedFormLogoUrl(path)
  if (!url) {
    await getSupabaseClient().storage.from(FORM_LOGO_BUCKET).remove([path])
    throw new Error('The logo uploaded, but its preview could not be opened.')
  }
  return { path, url }
}

export const SIGNATURE_AGREEMENT = 'I agree & sign'

function parseCourseForms(rows: unknown[]): Map<string, CourseForm[]> {
  const formsByCourse = new Map<string, CourseForm[]>()
  for (const row of rows) {
    const record = row as unknown as Record<string, unknown>
    if (typeof record.class_id !== 'string' || typeof record.template_id !== 'string') continue
    const template = Array.isArray(record.form_templates) ? record.form_templates[0] : record.form_templates
    if (!template || typeof template !== 'object') continue
    const templateRow = template as Record<string, unknown>
    if (templateRow.is_active === false || typeof templateRow.title !== 'string') continue
    const list = formsByCourse.get(record.class_id) ?? []
    list.push({
      courseId: record.class_id,
      templateId: record.template_id,
      title: templateRow.title,
      isMandatoryForEnrollment: record.is_mandatory_for_enrollment === true,
    })
    formsByCourse.set(record.class_id, list)
  }
  return formsByCourse
}

export interface ChildFormHistoryItem {
  id: string
  title: string
  signedAt: string
  sessionDate: string | null
  courseId: string | null
  courseName: string | null
  /** True when the row is a daily BUDS check-in rather than a seasonal waiver. */
  daily: boolean
}

/** Signed waivers and daily check-ins for one child, newest first. */
export async function fetchChildFormHistory(childId: string): Promise<ChildFormHistoryItem[]> {
  const supabase = getSupabaseClient()
  const pageSize = 500
  const allRows: unknown[] = []
  let includeSessionDate = true
  for (let offset = 0; ; offset += pageSize) {
    const readPage = () => supabase
      .from('form_submissions')
      .select(includeSessionDate
        ? 'id, class_id, signed_at, session_date, form_templates(title), classes(name)'
        : 'id, class_id, signed_at, form_templates(title), classes(name)')
      .eq('child_id', childId)
      .order('signed_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + pageSize - 1)

    let rows = await readPage()
    if (includeSessionDate && rows.error
      && (rows.error.code === '42703' || rows.error.code === 'PGRST204')
      && rows.error.message.includes('session_date')) {
      includeSessionDate = false
      rows = await readPage()
    }
    throwIfSupabaseError(rows.error)
    const batch = rows.data ?? []
    allRows.push(...batch)
    if (batch.length < pageSize) break
  }

  return allRows.flatMap((row) => {
    const record = row as Record<string, unknown>
    if (typeof record.id !== 'string' || typeof record.signed_at !== 'string') return []
    const template = Array.isArray(record.form_templates) ? record.form_templates[0] : record.form_templates
    const swimCourse = Array.isArray(record.classes) ? record.classes[0] : record.classes
    const title =
      template && typeof template === 'object' && typeof (template as { title?: unknown }).title === 'string'
        ? (template as { title: string }).title
        : 'Signed form'
    const courseName =
      swimCourse && typeof swimCourse === 'object' && typeof (swimCourse as { name?: unknown }).name === 'string'
        ? (swimCourse as { name: string }).name
        : null
    return [
      {
        id: record.id,
        title,
        signedAt: record.signed_at,
        sessionDate: typeof record.session_date === 'string' ? record.session_date.slice(0, 10) : null,
        courseId: typeof record.class_id === 'string' ? record.class_id : null,
        courseName,
        daily: typeof record.session_date === 'string' && record.session_date.length > 0,
      },
    ]
  })
}

export async function fetchParentCourseForms(
  pairs: Array<{ childId: string; courseId: string }>,
  sessionDate?: string,
): Promise<Map<string, ParentCourseForm[]>> {
  const result = new Map<string, ParentCourseForm[]>()
  const courseIds = [...new Set(pairs.map((pair) => pair.courseId.trim()).filter(Boolean))]
  const childIds = [...new Set(pairs.map((pair) => pair.childId.trim()).filter(Boolean))]
  if (courseIds.length === 0 || childIds.length === 0) return result

  const supabase = getSupabaseClient()
  const [formsResult, submissionsResult, coursesResult] = await Promise.all([
    supabase.from('class_forms').select('class_id, template_id, is_mandatory_for_enrollment, form_templates(title, is_active)')
      .in('class_id', courseIds),
    supabase.from('form_submissions').select('child_id, class_id, template_id, signed_at, session_date')
      .in('child_id', childIds).in('class_id', courseIds),
    supabase.from('classes').select('id, timezone').in('id', courseIds),
  ])
  throwIfSupabaseError(formsResult.error)
  throwIfSupabaseError(submissionsResult.error)
  throwIfSupabaseError(coursesResult.error)
  const formsByCourse = parseCourseForms(formsResult.data ?? [])
  const templateIds = [...new Set([...formsByCourse.values()].flatMap(forms => forms.map(form => form.templateId)))]
  const questionLinks = templateIds.length ? await supabase.from('form_template_questions')
    .select('template_id, question_bank(category)').in('template_id', templateIds) : { data: [], error: null }
  throwIfSupabaseError(questionLinks.error)
  const dailyTemplates = new Set<string>()
  for (const row of questionLinks.data ?? []) {
    const template = row as Record<string, unknown>
    const bank = Array.isArray(template.question_bank) ? template.question_bank[0] : template.question_bank
    if (bank && typeof bank === 'object' && (bank as Record<string, unknown>).category === ISR_BUDS_CATEGORY && typeof template.template_id === 'string') dailyTemplates.add(template.template_id)
  }
  const timezoneByCourse = new Map<string, string>()
  for (const row of coursesResult.data ?? []) timezoneByCourse.set(row.id, row.timezone || POOL_TIMEZONE_API_FALLBACK)
  const signedAtByKey = new Map<string, string>()
  for (const row of submissionsResult.data ?? []) {
    const record = row as Record<string, unknown>
    if (typeof record.child_id !== 'string' || typeof record.class_id !== 'string' || typeof record.template_id !== 'string') continue
    const daily = dailyTemplates.has(record.template_id)
    if (daily) {
      const zone = timezoneByCourse.get(record.class_id) ?? POOL_TIMEZONE_API_FALLBACK
      const signedDate = typeof record.session_date === 'string' ? record.session_date.slice(0, 10)
        : typeof record.signed_at === 'string' ? formatCalendarDateKey(new Date(record.signed_at), zone) : ''
      if (signedDate !== (sessionDate ?? formatCalendarDateKey(new Date(), zone))) continue
    } else if (record.session_date) continue
    if (typeof record.signed_at !== 'string') continue
    const key = `${record.child_id}:${record.class_id}:${record.template_id}`
    const previous = signedAtByKey.get(key)
    if (!previous || Date.parse(record.signed_at) > Date.parse(previous)) signedAtByKey.set(key, record.signed_at)
  }
  for (const [courseId, forms] of formsByCourse) formsByCourse.set(courseId, forms.map(form => ({ ...form, isDailyBuds: dailyTemplates.has(form.templateId) })))
  for (const pair of pairs) {
    const forms = formsByCourse.get(pair.courseId) ?? []
    if (!forms.length) continue
    result.set(formComplianceKey(pair.childId, pair.courseId), forms.map(form => {
      const signedAt = signedAtByKey.get(`${pair.childId}:${pair.courseId}:${form.templateId}`) ?? null
      return { ...form, signed: signedAt !== null, signedAt }
    }))
  }

  return result
}

export async function fetchParentQuestionnaire(input: {
  childId: string
  courseId: string
  templateId: string
}): Promise<ParentQuestionnaire | null> {
  const supabase = getSupabaseClient()
  const readLink = (workspaceFields: boolean) => supabase.from('class_forms')
    .select(workspaceFields
      ? 'class_id, template_id, form_templates(id, title, description, is_active, logo_path)'
      : 'class_id, template_id, form_templates(id, title, description, is_active)')
    .eq('class_id', input.courseId)
    .eq('template_id', input.templateId)
    .maybeSingle()
  let { data: link, error: linkError } = await readLink(true)
  if (linkError && isMissingBuilderColumn(linkError)) ({ data: link, error: linkError } = await readLink(false))

  throwIfSupabaseError(linkError)
  if (!link) return null

  const linkRow = link as Record<string, unknown>
  const templateValue = Array.isArray(linkRow.form_templates)
    ? linkRow.form_templates[0]
    : linkRow.form_templates
  if (!templateValue || typeof templateValue !== 'object') return null
  const template = templateValue as Record<string, unknown>
  if (typeof template.id !== 'string' || typeof template.title !== 'string') return null
  if (template.is_active === false) return null

  const readQuestions = (workspaceFields: boolean) => supabase.from('form_template_questions')
    .select(workspaceFields
      ? 'question_id, sort_order, is_required, display_label, placeholder_text, textarea_rows, question_bank(question_text, input_type, options)'
      : 'question_id, sort_order, is_required, question_bank(question_text, input_type, options)')
    .eq('template_id', input.templateId)
    .order('sort_order', { ascending: true })
  let { data: questionRows, error: questionError } = await readQuestions(true)
  if (questionError && isMissingBuilderColumn(questionError)) {
    ({ data: questionRows, error: questionError } = await readQuestions(false))
  }

  throwIfSupabaseError(questionError)

  const questions: FormTemplateQuestion[] = (questionRows ?? []).flatMap((row) => {
    const record = row as unknown as Record<string, unknown>
    if (typeof record.question_id !== 'string') return []
    const bankValue = Array.isArray(record.question_bank) ? record.question_bank[0] : record.question_bank
    if (!bankValue || typeof bankValue !== 'object') return []
    const bank = bankValue as Record<string, unknown>
    const inputType = asInputType(bank.input_type)
    if (typeof bank.question_text !== 'string' || !inputType) return []
    return [
      {
        questionId: record.question_id,
        questionText: bank.question_text,
        displayLabel: typeof record.display_label === 'string' ? record.display_label : undefined,
        placeholder: typeof record.placeholder_text === 'string' ? record.placeholder_text : '',
        textareaRows: typeof record.textarea_rows === 'number' ? record.textarea_rows : 4,
        inputType,
        options: parseQuestionOptions(bank.options),
        isRequired: record.is_required !== false,
        sortOrder: typeof record.sort_order === 'number' ? record.sort_order : 0,
      },
    ]
  })

  const questionIds = questions.map((question) => question.questionId)
  const { data: bankRows, error: bankError } = questionIds.length
    ? await supabase.from('question_bank').select('id, category').in('id', questionIds)
    : { data: [], error: null }
  throwIfSupabaseError(bankError)
  const isDailyBuds = (bankRows ?? []).some((row) => {
    const record = row as Record<string, unknown>
    return record.category === ISR_BUDS_CATEGORY
  })

  const { data: courseRow, error: courseError } = await supabase
    .from('classes')
    .select('timezone')
    .eq('id', input.courseId)
    .maybeSingle()
  throwIfSupabaseError(courseError)
  const timeZone =
    courseRow && typeof (courseRow as { timezone?: unknown }).timezone === 'string'
      ? (courseRow as { timezone: string }).timezone
      : POOL_TIMEZONE_API_FALLBACK
  const sessionDate = isDailyBuds ? formatCalendarDateKey(new Date(), timeZone) : null

  const existingQuery = supabase
    .from('form_submissions')
    .select('id')
    .eq('child_id', input.childId)
    .eq('class_id', input.courseId)
    .eq('template_id', input.templateId)
  const { data: existing, error: existingError } = sessionDate
    ? await existingQuery.eq('session_date', sessionDate).maybeSingle()
    : await existingQuery.is('session_date', null).maybeSingle()

  if (
    existingError &&
    sessionDate &&
    String((existingError as { message?: string }).message ?? '').toLowerCase().includes('session_date')
  ) {
    throw new Error(
      formatAppError(existingError),
    )
  }
  throwIfSupabaseError(existingError)

  const logoPath = typeof template.logo_path === 'string' ? template.logo_path : null
  return {
    templateId: template.id,
    courseId: input.courseId,
    title: template.title,
    description: typeof template.description === 'string' ? template.description : null,
    logoPath,
    logoUrl: await signedFormLogoUrl(logoPath),
    questions: isDailyBuds ? withFitnessIntakeQuestions(questions) : questions,
    alreadySigned: Boolean(existing),
    isDailyBuds,
    sessionDate,
    timeZone,
  }
}

export async function submitFormSignature(input: {
  childId: string
  courseId: string
  templateId: string
  signedBy: string
  answers: AnswerSnapshot[]
  legalTextSnapshot: string
  signatureDataUrl: string
  /** Pool-local day for a daily BUDS check-in. Omit for one-time enrollment forms. */
  sessionDate?: string | null
}): Promise<void> {
  const supabase = getSupabaseClient()
  const sessionDate = input.sessionDate?.trim() || null

  if (sessionDate) {
    const { data: existing, error: existingError } = await supabase
      .from('form_submissions')
      .select('id')
      .eq('child_id', input.childId)
      .eq('class_id', input.courseId)
      .eq('template_id', input.templateId)
      .eq('session_date', sessionDate)
      .maybeSingle()
    throwIfSupabaseError(existingError)

    if (existing && typeof (existing as { id?: unknown }).id === 'string') {
      const { data, error } = await supabase
        .from('form_submissions')
        .update({
          signed_by: input.signedBy,
          answers_json: input.answers,
          legal_text_snapshot: input.legalTextSnapshot,
          signature_data_url: input.signatureDataUrl,
          signed_at: new Date().toISOString(),
        })
        .eq('id', (existing as { id: string }).id)
        .select('id')
        .maybeSingle()
      throwIfSupabaseError(error)
      if (!data) throw new Error('This check-in can no longer be updated.')
      return
    }
  }

  const { error } = await supabase.from('form_submissions').insert({
    child_id: input.childId,
    class_id: input.courseId,
    template_id: input.templateId,
    signed_by: input.signedBy,
    answers_json: input.answers,
    legal_text_snapshot: input.legalTextSnapshot,
    signature_data_url: input.signatureDataUrl,
    ...(sessionDate ? { session_date: sessionDate } : {}),
  })

  if (error && (error as { code?: string }).code === '23505') {
    throw new Error('This questionnaire is already signed.')
  }
  throwIfSupabaseError(error)
}

export function formComplianceKey(childId: string, courseId: string): string {
  return `${childId}:${courseId}`
}

function firstEmbed(value: unknown): Record<string, unknown> | null {
  const row = Array.isArray(value) ? value[0] : value
  if (!row || typeof row !== 'object') return null
  return row as Record<string, unknown>
}

/** Most recent daily BUDS answers before this pool-local day. Meal time is left for the caller to drop. */
export async function fetchPreviousDailyAnswers(input: {
  childId: string
  courseId: string
  templateId: string
  sessionDate: string
  /** Read the check-in already saved for this date instead of the one before it. */
  current?: boolean
}): Promise<AnswerSnapshot[] | null> {
  const supabase = getSupabaseClient()
  const saved = supabase
    .from('form_submissions')
    .select('answers_json, session_date')
    .eq('child_id', input.childId)
    .eq('class_id', input.courseId)
    .eq('template_id', input.templateId)

  const { data, error } = await (input.current ? saved.eq('session_date', input.sessionDate) : saved.lt('session_date', input.sessionDate))
    .order('session_date', { ascending: false })
    .limit(1)

  if (error) {
    const message = String((error as { message?: string }).message ?? '').toLowerCase()
    if (message.includes('session_date')) return null
    throwIfSupabaseError(error)
  }
  const row = data?.[0] as { answers_json?: unknown } | undefined
  if (!row) return null
  const answers = parseFrozenAnswers(row.answers_json)
  return answers.length > 0 ? answers : null
}

function parseFrozenAnswers(value: unknown): AnswerSnapshot[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const row = item as Record<string, unknown>
    const inputType = asInputType(row.input_type)
    if (typeof row.question_text !== 'string' || !inputType) return []
    return [
      {
        question_text: row.question_text,
        input_type: inputType,
        answer: typeof row.answer === 'string' ? row.answer : '',
      },
    ]
  })
}

/**
 * BUDS check-ins signed on one calendar day (in the course timezone) for a course.
 * A template counts as BUDS when it includes any ISR Daily BUDS bank question.
 */
export async function fetchCourseBudsDay(input: {
  courseId: string
  childIds: string[]
  dateKey: string
  timeZone: string
}): Promise<CourseBudsDay> {
  const supabase = getSupabaseClient()
  const [bankResult, linksResult] = await Promise.all([
    supabase.from('question_bank').select('id, question_text, bank_order').eq('category', ISR_BUDS_CATEGORY),
    supabase
      .from('class_forms')
      .select('template_id, form_templates(is_active, form_template_questions(question_id))')
      .eq('class_id', input.courseId),
  ])

  throwIfSupabaseError(bankResult.error)
  throwIfSupabaseError(linksResult.error)

  const budsQuestionIds = new Set<string>()
  const bankOrderByText = new Map<string, number>()
  for (const row of bankResult.data ?? []) {
    const record = row as Record<string, unknown>
    if (typeof record.id === 'string') budsQuestionIds.add(record.id)
    if (typeof record.question_text === 'string' && typeof record.bank_order === 'number') {
      bankOrderByText.set(record.question_text, record.bank_order)
    }
  }

  const templateIds = (linksResult.data ?? []).flatMap((row) => {
    const record = row as Record<string, unknown>
    const template = firstEmbed(record.form_templates)
    if (typeof record.template_id !== 'string' || !template || template.is_active === false) return []
    const links = Array.isArray(template.form_template_questions) ? template.form_template_questions : []
    const usesBuds = links.some((link) => {
      const questionId = (link as Record<string, unknown>).question_id
      return typeof questionId === 'string' && budsQuestionIds.has(questionId)
    })
    return usesBuds ? [record.template_id] : []
  })

  const entriesByChild = new Map<string, ChildBudsEntry>()
  const dailyByChild = new Map<string, boolean>()
  const childIds = [...new Set(input.childIds.filter(Boolean))]
  if (templateIds.length === 0 || childIds.length === 0) return { templateIds, entriesByChild }

  const withSessionDate = await supabase
    .from('form_submissions')
    .select('id, child_id, template_id, signed_at, answers_json, session_date')
    .eq('class_id', input.courseId)
    .in('template_id', templateIds)
    .in('child_id', childIds)

  const loaded =
    withSessionDate.error &&
    String((withSessionDate.error as { message?: string }).message ?? '').toLowerCase().includes('session_date')
      ? await supabase
          .from('form_submissions')
          .select('id, child_id, template_id, signed_at, answers_json')
          .eq('class_id', input.courseId)
          .in('template_id', templateIds)
          .in('child_id', childIds)
      : withSessionDate

  const { data, error } = loaded
  throwIfSupabaseError(error)

  for (const row of data ?? []) {
    const record = row as Record<string, unknown>
    if (typeof record.id !== 'string' || typeof record.child_id !== 'string' || typeof record.signed_at !== 'string') {
      continue
    }
    const signed = new Date(record.signed_at)
    if (Number.isNaN(signed.getTime())) continue
    const sessionDate = typeof record.session_date === 'string' ? record.session_date.slice(0, 10) : null
    const onDay = sessionDate
      ? sessionDate === input.dateKey
      : formatCalendarDateKey(signed, input.timeZone) === input.dateKey
    if (!onDay) continue
    const existing = entriesByChild.get(record.child_id)
    const candidateIsDaily = Boolean(sessionDate)
    const existingIsDaily = dailyByChild.get(record.child_id) === true
    if (existing) {
      if (existingIsDaily && !candidateIsDaily) continue
      if (existingIsDaily === candidateIsDaily && existing.signedAt >= record.signed_at) continue
    }
    dailyByChild.set(record.child_id, candidateIsDaily)
    entriesByChild.set(record.child_id, {
      childId: record.child_id,
      submissionId: record.id,
      signedAt: record.signed_at,
      groups: groupBudsAnswers(parseFrozenAnswers(record.answers_json), bankOrderByText),
    })
  }

  return { templateIds, entriesByChild }
}

export async function fetchFormSubmissionReview(submissionId: string): Promise<FormSubmissionReview | null> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('form_submissions')
    .select(
      'id, child_id, class_id, template_id, signed_by, signed_at, session_date, answers_json, legal_text_snapshot, signature_data_url',
    )
    .eq('id', submissionId)
    .maybeSingle()

  throwIfSupabaseError(error)
  if (!data) return null

  const record = data as Record<string, unknown>
  if (typeof record.id !== 'string' || typeof record.class_id !== 'string' || typeof record.signed_at !== 'string') {
    return null
  }

  const childId = typeof record.child_id === 'string' ? record.child_id : ''
  const signedBy = typeof record.signed_by === 'string' ? record.signed_by : ''
  const templateId = typeof record.template_id === 'string' ? record.template_id : ''

  const courseId = record.class_id
  const [childResult, parentResult, templateResult, courseResult] = await Promise.all([
    childId
      ? supabase.from('children').select('first_name, last_name, date_of_birth').eq('id', childId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    signedBy
      ? supabase.from('profiles').select('full_name').eq('id', signedBy).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    templateId
      ? supabase.from('form_templates').select('title').eq('id', templateId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase.from('classes').select('name').eq('id', courseId).maybeSingle(),
  ])

  throwIfSupabaseError(childResult.error)
  throwIfSupabaseError(parentResult.error)
  throwIfSupabaseError(templateResult.error)
  throwIfSupabaseError(courseResult.error)

  const child = childResult.data as { first_name?: string; last_name?: string; date_of_birth?: string | null } | null
  const swimmerName = [child?.first_name, child?.last_name].filter(Boolean).join(' ') || 'Student'
  const parent = parentResult.data as { full_name?: string } | null
  const template = templateResult.data as { title?: string } | null
  const courseRow = courseResult.data as { name?: string } | null

  return {
    id: record.id,
    childId,
    courseId,
    templateId,
    signedBy,
    swimmerName,
    swimmerDateOfBirth: typeof child?.date_of_birth === 'string' ? child.date_of_birth : null,
    parentName: parent?.full_name?.trim() || 'Parent',
    templateTitle: template?.title?.trim() || 'Questionnaire',
    courseName: courseRow?.name?.trim() || null,
    signedAt: record.signed_at,
    legalTextSnapshot: typeof record.legal_text_snapshot === 'string' ? record.legal_text_snapshot : null,
    signatureDataUrl: typeof record.signature_data_url === 'string' ? record.signature_data_url : null,
    sessionDate: typeof record.session_date === 'string' ? record.session_date.slice(0, 10) : null,
    answers: parseFrozenAnswers(record.answers_json),
  }
}


export async function fetchParentCourseInviteCode(courseId: string): Promise<string | null> {
  const { data, error } = await getSupabaseClient().from('classes').select('class_code').eq('id', courseId).maybeSingle()
  throwIfSupabaseError(error)
  return typeof data?.class_code === 'string' ? data.class_code : null
}
