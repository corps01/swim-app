import type { ChildEnrollmentDraft, EnrollChildInput, EnrollChildResult } from '../../types/enrollment'
import { formatAppError } from '../errors'
import {
  CLASS_CODE_NOT_FOUND_MESSAGE,
} from '../classCode'
import { normalizeDateOnlyString } from '../dateOnly'
import { resolveClassByCode } from './classes'
import { assertParentEnrollmentSession } from './sessionGuards'
import { getSupabaseClient } from '../supabase'

const INVALID_INVITE_MESSAGE = CLASS_CODE_NOT_FOUND_MESSAGE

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
    throw new Error('Choose either an existing swimmer or enter details for a new one.')
  }
  if (!hasChildId && !hasNewChild) {
    throw new Error('Select an existing swimmer or add a new one.')
  }
  return hasChildId ? 'existing' : 'new'
}

/** Resolves a class from a 6-character class code (via SECURITY DEFINER RPC). */
export async function resolveClassInviteCode(code: string) {
  const resolved = await resolveClassByCode(code)
  if (!resolved) {
    throw new Error(INVALID_INVITE_MESSAGE)
  }
  return resolved
}

/** Creates the swimmer, enrollment, and every requested weekday in one transaction. */
export async function enrollChildInClass(input: EnrollChildInput): Promise<EnrollChildResult> {
  await assertParentEnrollmentSession(input.parentUserId)
  resolveChildTarget(input)
  if (input.child) validateNewChild(input.child)
  const { data, error } = await getSupabaseClient().rpc('enroll_with_slot', {
    p_request_id: input.requestId,
    p_class_code: input.classCode,
    p_child_id: input.childId ?? null,
    p_child: input.child ?? null,
    p_slot_start: input.slotStart ?? null,
    p_days: input.slotDays ?? null,
  })
  if (error) throw new Error(formatAppError(error))
  if (!data?.childId || !data?.classId) throw new Error('Enrollment could not be confirmed. Retry this request.')
  return data as EnrollChildResult
}
