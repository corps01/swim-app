import { normalizeDateOnlyString } from '../dateOnly'
import { formatAppError } from '../errors'
import { getSupabaseClient } from '../supabase'

export interface UpdateChildInput {
  firstName: string
  lastName: string
  dateOfBirth: string
  notes: string
}

export async function createChildForParent(input: UpdateChildInput): Promise<string> {
  const firstName = input.firstName.trim()
  const lastName = input.lastName.trim()
  const dateOfBirth = normalizeDateOnlyString(input.dateOfBirth)
  if (!firstName || !lastName || !dateOfBirth) {
    throw new Error('First name, last name, and a valid date of birth are required.')
  }

  const { data, error } = await getSupabaseClient().rpc('create_child_for_parent', {
    p_first_name: firstName,
    p_last_name: lastName,
    p_date_of_birth: dateOfBirth,
    p_notes: input.notes.trim() || null,
  })
  if (error) throw new Error(formatAppError(error))
  if (typeof data !== 'string' || !data) {
    throw new Error('The child profile could not be created. Please try again.')
  }
  return data
}

export async function updateChildForParent(childId: string, input: UpdateChildInput): Promise<void> {
  const dateOfBirth = normalizeDateOnlyString(input.dateOfBirth)
  if (!dateOfBirth) {
    throw new Error('Date of birth must be a valid YYYY-MM-DD value.')
  }

  const supabase = getSupabaseClient()
  const { error } = await supabase
    .from('children')
    .update({
      first_name: input.firstName.trim(),
      last_name: input.lastName.trim(),
      date_of_birth: dateOfBirth,
      notes: input.notes.trim() || null,
    })
    .eq('id', childId)

  if (error) throw new Error(formatAppError(error))
}
