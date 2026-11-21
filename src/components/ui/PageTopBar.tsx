import type { ReactNode } from 'react'
import { MaterialIcon } from './MaterialIcon'

export interface PageTopBarProps {
  /** Where back goes, e.g. "Courses". */
  backLabel: string
  onBack: () => void
  /** The screen's one primary action. */
  action?: ReactNode
}

/** Back link and primary action for detail screens, shown under the role shell's tab header. */
export function PageTopBar({ backLabel, onBack, action }: PageTopBarProps) {
  return (
    <div className="flex items-center justify-between gap-3 py-3">
      <button
        type="button"
        onClick={onBack}
        className="-ml-2 inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-cyan-800 hover:bg-slate-100"
      >
        <MaterialIcon name="arrow_back" size={20} />
        {backLabel}
      </button>
      {action}
    </div>
  )
}
