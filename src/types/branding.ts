export interface InstructorBranding {
  instructorId: string
  businessName: string
  logoPath: string | null
  logoUrl: string | null
  studentTermSingular: string
  studentTermPlural: string
}

export const DEFAULT_STUDENT_TERM_SINGULAR = 'student'
export const DEFAULT_STUDENT_TERM_PLURAL = 'students'

export function defaultBranding(instructorId = '', businessName = 'SplashPass'): InstructorBranding {
  return {
    instructorId,
    businessName,
    logoPath: null,
    logoUrl: null,
    studentTermSingular: DEFAULT_STUDENT_TERM_SINGULAR,
    studentTermPlural: DEFAULT_STUDENT_TERM_PLURAL,
  }
}

export function capitalizeLabel(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value
}

export function studentTermForCount(branding: InstructorBranding, count: number): string {
  return count === 1 ? branding.studentTermSingular : branding.studentTermPlural
}

export function replaceStudentTerminology(value: string, branding: InstructorBranding): string {
  return value
    .replace(/\bchildren\b/gi, branding.studentTermPlural)
    .replace(/\bchild's\b/gi, `${branding.studentTermSingular}'s`)
    .replace(/\bchild\b/gi, branding.studentTermSingular)
    .replace(/\bswimmers\b/gi, branding.studentTermPlural)
    .replace(/\bswimmer\b/gi, branding.studentTermSingular)
}
