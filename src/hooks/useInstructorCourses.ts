import { useAccountList } from './useAccountList'
import { fetchInstructorCourses } from '../lib/api/courses'

export function useInstructorCourses(instructorId: string | undefined) {
  const { rows, ...status } = useAccountList(instructorId, fetchInstructorCourses)
  return { courses: rows, ...status }
}
