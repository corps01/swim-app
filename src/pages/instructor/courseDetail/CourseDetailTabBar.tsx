import { MaterialIcon } from '../../../components/ui'
import { cn } from '../../../lib/cn'
import { COURSE_DETAIL_TABS, type CourseDetailTab } from './types'

interface CourseDetailTabBarProps {
  active: CourseDetailTab
  onSelect: (tab: CourseDetailTab) => void
}

export function CourseDetailTabBar({ active, onSelect }: CourseDetailTabBarProps) {
  return (
    <nav aria-label="Course tools" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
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
              'inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border text-sm font-semibold shadow-sm',
              selected
                ? 'border-emerald-400 bg-emerald-50 text-cyan-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-cyan-800',
            )}
          >
            <MaterialIcon name={tab.icon} size={18} className="text-cyan-700" />
            {tab.label}
          </button>
        )
      })}
    </nav>
  )
}
