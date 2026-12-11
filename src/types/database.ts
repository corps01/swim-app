export type UserRole = 'instructor' | 'parent'

export type ChildInstructorStatus = 'active' | 'inactive' | 'pending'

export interface PaymentMethod {
  provider: 'paypal' | 'square' | 'venmo' | 'zelle' | 'cashapp' | 'custom'
  account_identifier: string
  instructions: string
  is_active: boolean
}

export interface Profile {
  id: string
  role: UserRole
  full_name: string
  phone: string | null
  created_at: string
  avatar_path: string | null
}

export interface ProfileInsert {
  id: string
  role: UserRole
  full_name: string
  phone?: string | null
}

export interface Child {
  id: string
  first_name: string
  last_name: string
  date_of_birth: string
  notes: string | null
  avatar_path: string | null
  created_at: string
}

export interface ChildInsert {
  first_name: string
  last_name: string
  date_of_birth: string
  notes?: string | null
}

export interface ParentChildRelationship {
  id: string
  parent_id: string
  child_id: string
  relationship: string | null
  created_at: string
}

export interface ParentChildRelationshipInsert {
  parent_id: string
  child_id: string
  relationship?: string | null
}

export interface ChildInstructorRelationship {
  id: string
  child_id: string
  instructor_id: string
  status: ChildInstructorStatus
  class_id: string | null
  slot_start_time: string | null
  created_at: string
}

export interface ChildInstructorRelationshipInsert {
  child_id: string
  instructor_id: string
  status?: ChildInstructorStatus
}
