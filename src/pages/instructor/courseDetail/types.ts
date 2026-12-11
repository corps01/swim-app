export type CourseDetailTab = 'roster' | 'schedule' | 'forms' | 'share'

export const COURSE_DETAIL_TABS: { id: CourseDetailTab; label: string; icon: string }[] = [
  { id: 'roster', label: 'Students', icon: 'groups' },
  { id: 'schedule', label: 'Schedule', icon: 'schedule' },
  { id: 'forms', label: 'Forms', icon: 'health_and_safety' },
  { id: 'share', label: 'Share', icon: 'qr_code_2' },
]
