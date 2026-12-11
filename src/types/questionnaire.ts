export type FormInputType = 'text' | 'textarea' | 'yes_no' | 'select'

export interface QuestionBankItem {
  id: string
  instructorId: string | null
  category: string
  questionText: string
  inputType: FormInputType
  options: string[] | null
  bankOrder: number | null
  requiredByDefault: boolean
  createdAt: string
}

export interface FormTemplate {
  id: string
  title: string
  description: string | null
  isActive: boolean
  createdAt: string
  logoPath?: string | null
  logoUrl?: string | null
}

export interface FormTemplateSummary extends FormTemplate {
  questionCount: number
  courseCount: number
  courseIds: string[]
}

export interface FormTemplateQuestion {
  questionId: string
  sortOrder: number
  isRequired: boolean
  questionText: string
  displayLabel?: string
  placeholder?: string
  textareaRows?: number
  inputType: FormInputType
  options: string[]
}

export type FormTemplateQuestionLink = Pick<FormTemplateQuestion, 'questionId' | 'sortOrder' | 'isRequired' | 'displayLabel' | 'placeholder' | 'textareaRows'>

export interface CourseForm {
  courseId: string
  templateId: string
  title: string
  isMandatoryForEnrollment: boolean
  isDailyBuds?: boolean
}

export interface ParentCourseForm extends CourseForm {
  signed: boolean
  signedAt?: string | null
}

export interface FormCourseLink {
  courseId: string
  isMandatoryForEnrollment: boolean
}

export interface FormTemplateDetail extends FormTemplate {
  questions: FormTemplateQuestionLink[]
  courseLinks: FormCourseLink[]
}

export interface SaveFormTemplateInput {
  templateId: string | null
  title: string
  description: string
  isActive: boolean
  questions: Array<Pick<FormTemplateQuestion, 'questionId' | 'isRequired' | 'displayLabel' | 'placeholder' | 'textareaRows'>>
  courseLinks: FormCourseLink[]
  logoPath?: string | null
}

export interface ParentQuestionnaire extends Pick<FormTemplate, 'title' | 'description'> {
  templateId: string
  courseId: string
  logoPath: string | null
  logoUrl: string | null
  questions: FormTemplateQuestion[]
  sessionStartsAt?: string | null
  alreadySigned: boolean
  /** True when this template includes the ISR Daily BUDS bank. */
  isDailyBuds: boolean
  /** Pool-local calendar day (`courses.timezone`) the daily BUDS row is stored under. */
  sessionDate: string | null
  timeZone: string | null
}

/** Frozen row stored in form_submissions.answers_json. */
export interface AnswerSnapshot {
  question_text: string
  input_type: FormInputType
  answer: string
}

export interface FormSubmission {
  id: string
  childId: string
  courseId: string
  templateId: string
  signedBy: string
  answers: AnswerSnapshot[]
  legalTextSnapshot: string | null
  signatureDataUrl: string | null
  signedAt: string
}

export interface FormSubmissionReview extends FormSubmission {
  swimmerName: string
  swimmerDateOfBirth: string | null
  parentName: string
  templateTitle: string
  courseName: string | null
  /** Pool-local day for a daily BUDS check-in; null for seasonal forms. */
  sessionDate: string | null
}

export interface BudsAnswerGroup {
  sectionId: string
  label: string
  answers: AnswerSnapshot[]
}

export interface ChildBudsEntry {
  childId: string
  submissionId: string
  signedAt: string
  groups: BudsAnswerGroup[]
}

export interface CourseBudsDay {
  /** Active templates on this course that include ISR Daily BUDS questions. */
  templateIds: string[]
  entriesByChild: Map<string, ChildBudsEntry>
}
