import type { SessionSlotAssignment } from './courseSchedule'
import { ageFromDateOnly, formatDateOnlyForDisplay } from './dateOnly'

export type ParentEnrollmentBadge = 'enrolled' | 'not_enrolled'

export interface SwimmerCourseEnrollment {
  courseId: string | null
  courseName: string | null
  courseTypeName: string | null
  scheduleDetails: string | null
  location: string | null
  instructorName: string | null
  seasonStart: string | null
  seasonEnd: string | null
  slotStartTime: string | null
  slotIntervalMinutes: number | null
  slotAssignments: SessionSlotAssignment[]
  status: 'active' | 'pending' | 'inactive'
  price: number | null
  currency: string
  paymentTermsNotes: string | null
}

export interface SwimmerRosterEntry {
  id: string
  firstName: string
  lastName: string
  dateOfBirth: string
  notes: string
  enrollments: SwimmerCourseEnrollment[]
  enrollmentBadge: ParentEnrollmentBadge
  avatarUrl: string | null
}

export function formatDateOfBirth(isoDate: string): string {
  return formatDateOnlyForDisplay(isoDate)
}

export function ageFromDateOfBirth(isoDate: string): number | null {
  return ageFromDateOnly(isoDate)
}

export function swimmerHasActiveCourse(enrollment: SwimmerRosterEntry): boolean {
  return enrollment.enrollments.some((row) => row.status === 'active' && Boolean(row.courseId))
}
