import { WorkspaceTabs } from '../../../components/ui/WorkspaceTabs'
import { COURSE_DETAIL_TABS, type CourseDetailTab } from './types'

export function CourseDetailTabBar({ active, onSelect }: { active: CourseDetailTab; onSelect: (tab: CourseDetailTab) => void }) {
  return <WorkspaceTabs id="course-tools" label="Course tools" items={COURSE_DETAIL_TABS} active={active}
    onSelect={onSelect} className="grid-cols-2 sm:grid-cols-4" />
}
