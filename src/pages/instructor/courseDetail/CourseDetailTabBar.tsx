import { MaterialIcon } from '../../../components/ui'
import { cn } from '../../../lib/cn'
import { COURSE_DETAIL_TABS, type CourseDetailTab } from './types'

interface CourseDetailTabBarProps {
  active: CourseDetailTab
  onSelect: (tab: CourseDetailTab) => void
}

export function CourseDetailTabBar({ active, onSelect }: CourseDetailTabBarProps) {
  return (
    <nav role="tablist" aria-label="Course tools" className="grid grid-cols-2 gap-1 rounded-xl border border-sky-50 bg-sky-50/70 p-1 sm:grid-cols-4">
      {COURSE_DETAIL_TABS.map((tab) => {
        const selected = active === tab.id
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onSelect(tab.id)}
            className={cn(
              'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-800',
              selected
                ? 'bg-white text-sky-800 shadow-sm'
                : 'text-slate-600 hover:bg-white/80 hover:text-sky-800',
            )}
          >
            <MaterialIcon name={tab.icon} size={18} className="text-sky-800" />
            {tab.label}
          </button>
        )
      })}
    </nav>
  )
}
