import type { NewCourseScheduleInput } from '../lib/courseSchedule'

export interface SwimCourse {
  id: string
  instructor_id: string
  name: string
  location: string | null
  schedule_details: string | null
  timezone: string
  courseCode: string
  max_capacity: number | null
  slot_interval_minutes: number | null
  price: number | null
  currency: string
  payment_terms_notes: string | null
  created_at: string
}

export interface SwimCourseInsert {
  timezone: string
  name: string
  location?: string | null
  max_capacity?: number | null
  price?: number | null
  currency?: string
  payment_terms_notes?: string | null
  schedule: NewCourseScheduleInput
}

export interface ResolvedCourseInvite {
  courseId: string
  instructorId: string
  instructorName: string
  courseName: string
  courseCode: string
  location: string | null
  scheduleDetails: string | null
  price: number | null
  currency: string
  paymentTermsNotes: string | null
  maxCapacity: number | null
  spotsLeft: number | null
  status: 'draft'|'open'|'full'|'cancelled'|'completed'
  ageMin: number | null
  ageMax: number | null
  waitlistEnabled: boolean
}
