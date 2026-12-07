import type { ChildEnrollmentDraft, EnrollChildInput, EnrollChildResult } from '../../types/enrollment'
import { formatAppError } from '../errors'
import {
  COURSE_CODE_NOT_FOUND_MESSAGE,
} from '../courseCode'
import { normalizeDateOnlyString } from '../dateOnly'
import { resolveCourseByCode } from './courses'
import { assertParentEnrollmentSession } from './sessionGuards'
import { getSupabaseClient } from '../supabase'

const INVALID_INVITE_MESSAGE = COURSE_CODE_NOT_FOUND_MESSAGE

function validateNewChild(child: ChildEnrollmentDraft) {
  if (!child.firstName.trim() || !child.lastName.trim() || !child.dateOfBirth) {
    throw new Error('Child name and date of birth are required.')
  }
  if (!normalizeDateOnlyString(child.dateOfBirth)) {
    throw new Error('Date of birth must be a valid YYYY-MM-DD value.')
  }
}

function resolveChildTarget(input: EnrollChildInput): 'existing' | 'new' {
  const hasChildId = Boolean(input.childId?.trim())
  const hasNewChild = Boolean(input.child)

  if (hasChildId && hasNewChild) {
    throw new Error('Choose either an existing student or enter details for a new one.')
  }
  if (!hasChildId && !hasNewChild) {
    throw new Error('Select an existing student or add a new one.')
  }
  return hasChildId ? 'existing' : 'new'
}

/** Resolves a course from a 6-character course code (via SECURITY DEFINER RPC). */
export async function resolveCourseInviteCode(code: string) {
  const resolved = await resolveCourseByCode(code)
  if (!resolved) {
    throw new Error(INVALID_INVITE_MESSAGE)
  }
  return resolved
}

/** Creates the swimmer, enrollment, and every requested weekday in one transaction. */
export async function enrollChildInCourse(input: EnrollChildInput): Promise<EnrollChildResult> {
  await assertParentEnrollmentSession(input.parentUserId)
  resolveChildTarget(input)
  if (input.child) validateNewChild(input.child)
  const { data, error } = await getSupabaseClient().rpc('enroll_with_slot', {
    p_request_id: input.requestId,
    p_class_code: input.courseCode,
    p_child_id: input.childId ?? null,
    p_child: input.child ?? null,
    p_slot_start: input.slotStart ?? null,
    p_days: input.slotDays ?? null,
  })
  if (error) throw new Error(formatAppError(error))
  if (!data?.childId || !data?.classId) throw new Error('Enrollment could not be confirmed. Retry this request.')
  const { classId: courseId, classLabel: courseLabel, ...enrollment } = data
  return { ...enrollment, courseId, courseLabel } as EnrollChildResult
}
