import { sessionQuestionLabel } from './sessionTerminology'
type SupabaseLikeError = {
  message?: string
  hint?: string
  details?: string
  code?: string
}

export function throwIfSupabaseError(error: unknown): void {
  if (error) {
    throw new Error(formatAppError(error))
  }
}

export function formatAppError(err: unknown): string {
  // Preserve schema identifiers and migration paths while updating human-readable server messages.
  return sessionQuestionLabel(formatRawAppError(err)).replace(/(?<![\w/-])(classes|class)(?![\w/-])/gi, (word) => {
    const course = word.toLowerCase() === 'classes' ? 'courses' : 'course'
    if (word === word.toUpperCase()) return course.toUpperCase()
    return word[0] === word[0].toUpperCase() ? course[0].toUpperCase() + course.slice(1) : course
  })
}

function formatRawAppError(err: unknown): string {
  if (typeof err === 'string' && err.trim()) return err.trim()

  if (err instanceof Error && err.message.trim()) {
    return enrichMessage(err.message, err as SupabaseLikeError)
  }

  if (err && typeof err === 'object') {
    const e = err as SupabaseLikeError
    const parts = [e.message, e.hint, e.details].filter(
      (part): part is string => typeof part === 'string' && part.trim().length > 0,
    )
    if (parts.length > 0) {
      return enrichMessage(parts.join(' — '), e)
    }
  }

  return 'Something went wrong. Please try again.'
}

function enrichMessage(message: string, err: SupabaseLikeError): string {
  if (message.includes('Run docs/sql/01-core-rls.sql')) return message
  const lower = message.toLowerCase()
  if (['42P01','PGRST202','PGRST204','PGRST205'].includes(err.code ?? '')) {
    if (/billing|payment_obligations|payment_records|payment_provider_events|payment_receipts|payment_document_settings|enrollment_pricing|student_price/.test(lower)) return `${message} Apply docs/sql/25-student-billing.sql after migration 24, then reload.`
    if (/max_students|class_slot_availability/.test(lower)) return `${message} Apply docs/sql/24-group-session-capacity.sql after migration 23, then reload.`
  }
  if (lower.includes('instructor_public_page') || lower.includes('public_course_listings')) {
    return `${message} Run docs/sql/17-public-instructor-pages.sql in Supabase SQL Editor to enable public instructor pages.`
  }
  if (
    err.code === '42501' ||
    lower.includes('permission denied') ||
    lower.includes('row-level security') ||
    lower.includes('row level security')
  ) {
    return `${message} Run docs/sql/01-core-rls.sql in Supabase SQL Editor (profiles policies + GRANTs), then sign in again.`
  }
  if (
    lower.includes('slot_interval_minutes') ||
    lower.includes('slot_start_time') ||
    lower.includes('class_slot_assignments') ||
    lower.includes('assign_class_slot')
  ) {
    return `${message} Run docs/sql/12-class-slots.sql in Supabase SQL Editor to add session time slots.`
  }
  return message
}

/** Keep database and migration diagnostics out of family-facing error messages. */
export function parentErrorMessage(message: string | null | undefined): string {
  if (!message) return ''
  const technicalDetail = /docs\/sql\/|\b(?:PGRST\d+|SQLSTATE)\b|\b(?:public|auth|storage)\.[a-z_]+\b|\b[a-z][a-z\d]*_[a-z\d_]+\b|\b(?:row.level security|schema cache|foreign key constraint|duplicate key|invalid input syntax|permission denied|relation .+ does not exist)\b/i
  return technicalDetail.test(message) ? 'We couldn’t complete that request. Please try again.' : message
}
