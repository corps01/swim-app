import type { NewClassScheduleInput } from '../lib/classSchedule'

export interface SwimClass {
  id: string
  instructor_id: string
  name: string
  location: string | null
  schedule_details: string | null
  timezone: string
  class_code: string
  max_capacity: number | null
  slot_interval_minutes: number | null
  price: number | null
  currency: string
  payment_terms_notes: string | null
  created_at: string
}

export interface SwimClassInsert {
  timezone: string
  name: string
  location?: string | null
  max_capacity?: number | null
  price?: number | null
  currency?: string
  payment_terms_notes?: string | null
  schedule: NewClassScheduleInput
}

export interface ResolvedClassInvite {
  classId: string
  instructorId: string
  instructorName: string
  className: string
  classCode: string
  location: string | null
  scheduleDetails: string | null
  price: number | null
  currency: string
  paymentTermsNotes: string | null
}
