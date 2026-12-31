import { capitalizeLabel, studentTermForCount } from '../types/branding'
import { useBranding } from './BrandingContext'

export type StudentWords = ReturnType<typeof useStudentWords>

/** The business's own word for students. Avoid "a" or "an" before it: the word can start with any letter. */
export function useStudentWords() {
  const { branding } = useBranding()
  const one = branding.studentTermSingular, many = branding.studentTermPlural
  return {
    one, many, One: capitalizeLabel(one), Many: capitalizeLabel(many),
    /** "1 swimmer", "3 swimmers" */
    count: (n: number) => `${n} ${studentTermForCount(branding, n)}`,
  }
}
