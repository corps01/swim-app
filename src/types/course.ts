import type { CoursePolicy } from '../lib/api/schedule'
import type { NewCourseScheduleInput } from '../lib/courseSchedule'

export interface CoursePaymentInstallment {
  name: string
  value: number
  dueRule: 'enrollment' | 'course_start'
  daysBefore: number
}

export interface CoursePaymentSchedule {
  kind: 'percent' | 'fixed'
  totalAmount: number
  estimatedSessionCount: number
  stages: CoursePaymentInstallment[]
}

export interface CourseType {
  id: string
  instructor_id: string
  name: string
  duration_minutes: number | null
  notes: string | null
  created_at: string
  updated_at: string
}

export interface SwimCourse {
  id: string
  instructor_id: string
  name: string
  course_type_id: string | null
  course_type_name: string | null
  location: string | null
  schedule_details: string | null
  timezone: string
  courseCode: string
  max_capacity: number | null
  slot_interval_minutes: number | null
  price: number | null
  currency: string
  payment_terms_notes: string | null
  payment_schedule: CoursePaymentSchedule | null
  created_at: string
}

export interface SwimCourseInsert {
  timezone: string
  name: string
  course_type_id?: string | null
  location?: string | null
  max_capacity?: number | null
  price?: number | null
  currency?: string
  payment_terms_notes?: string | null
  payment_schedule?: CoursePaymentSchedule | null
  schedule: NewCourseScheduleInput
}

export interface ResolvedCourseInvite {
  policy: CoursePolicy | null
  courseId: string
  instructorId: string
  instructorName: string
  courseName: string
  courseTypeName: string | null
  courseCode: string
  location: string | null
  scheduleDetails: string | null
  price: number | null
  currency: string
  paymentTermsNotes: string | null
  paymentSchedule: CoursePaymentSchedule | null
  maxCapacity: number | null
  spotsLeft: number | null
  status: 'draft'|'open'|'full'|'cancelled'|'completed'
  ageMin: number | null
  ageMax: number | null
  waitlistEnabled: boolean
  bookingOpensAt: string | null
  bookingClosesAt: string | null
  timezone: string
}
