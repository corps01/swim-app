import type { SessionDeckSwimmer } from '../../lib/api/sessionDeck'
import type { DeckFitness } from '../../lib/api/budsClearance'
import type { AttendanceMark } from '../../lib/sessionAttendance'
import { getDeckClearanceState, type DeckClearanceStatus } from '../../utils/healthClearance'
import { DeckSwimmerCard } from '../../components/instructor/DeckSwimmerCard'
import { EmptyState, MaterialIcon } from '../../components/ui'
import { cn } from '../../lib/cn'

export type DeckRosterFilter = 'all' | 'cleared' | 'alert' | 'missing'

interface DeckRosterProps {
  swimmers: SessionDeckSwimmer[]
  pendingMarks: ReadonlySet<string>
  marks: Record<string, AttendanceMark>
  fitnessByChild: Map<string, DeckFitness>
  formPendingByChild: Map<string, boolean>
  checksAvailable: boolean
  filter: DeckRosterFilter
  onFilter: (filter: DeckRosterFilter) => void
  onOpenSwimmer: (childId: string) => void
  onOpenSignedForm: (childId: string) => void
  onMarkAttendance: (childId: string, mark: AttendanceMark) => void
  onLogProgress: (childId: string) => void
  onShare: () => void
}

function matches(filter: DeckRosterFilter, status: DeckClearanceStatus): boolean {
  if (filter === 'all') return true
  if (filter === 'cleared') return status === 'CLEARED'
  if (filter === 'alert') return status === 'BARRED' || status === 'CAUTION'
  return status === 'FORM_PENDING'
}

export function DeckRoster({
  swimmers,
  marks,
  pendingMarks,
  fitnessByChild,
  formPendingByChild,
  checksAvailable,
  filter,
  onFilter,
  onOpenSwimmer,
  onOpenSignedForm,
  onMarkAttendance,
  onLogProgress,
  onShare,
}: DeckRosterProps) {
  const states = swimmers.map((swimmer) =>
    getDeckClearanceState(
      { formPending: formPendingByChild.get(swimmer.childId) ?? false, checksAvailable },
      fitnessByChild.get(swimmer.childId) ?? null,
    ),
  )
  const counts = {
    all: swimmers.length,
    cleared: states.filter((state) => state.status === 'CLEARED').length,
    alert: states.filter((state) => state.status === 'BARRED' || state.status === 'CAUTION').length,
    missing: states.filter((state) => state.status === 'FORM_PENDING').length,
  }
  const visible = swimmers.filter((_, index) => matches(filter, states[index].status))
  const filters: { id: DeckRosterFilter; label: string; count: number; dot?: string }[] = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'cleared', label: 'Cleared', count: counts.cleared, dot: 'bg-emerald-600' },
    { id: 'alert', label: 'Alerts', count: counts.alert, dot: 'bg-red-500' },
    { id: 'missing', label: 'Missing forms', count: counts.missing, dot: 'bg-amber-400' },
  ]

  if (swimmers.length === 0) {
    return (
      <EmptyState
        title="No students assigned to this Session"
        description="Check the Course schedule or invite a family to enroll."
        action={
          <button
            type="button"
            onClick={onShare}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-white shadow-sm hover:bg-primary-hover"
          >
            <MaterialIcon name="ios_share" size={18} />
            Share invite
          </button>
        }
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Filter students" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 md:grid-cols-4">
        {filters.map((item) => {
          const active = filter === item.id
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => onFilter(item.id)}
              className={cn(
                'inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-semibold',
                active ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600 hover:text-slate-900',
              )}
            >
              {item.dot ? <span aria-hidden className={cn('size-2 rounded-full', item.dot)} /> : null}
              {item.label}
              <span className="font-normal text-slate-500">{item.count}</span>
            </button>
          )
        })}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title="No students match this filter"
          action={
            <button
              type="button"
              onClick={() => onFilter('all')}
              className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-sky-700 hover:bg-slate-50"
            >
              Show everyone
            </button>
          }
        />
      ) : (
        <ul className="stagger flex flex-col gap-3">
          {visible.map((swimmer) => (
            <li key={swimmer.childId}>
              <DeckSwimmerCard
                savingAttendance={pendingMarks.has(swimmer.childId)}
                swimmer={swimmer}
                mark={marks[swimmer.childId] ?? 'unmarked'}
                formPending={formPendingByChild.get(swimmer.childId) ?? false}
                checksAvailable={checksAvailable}
                fitness={fitnessByChild.get(swimmer.childId) ?? null}
                onOpenSwimmer={() => onOpenSwimmer(swimmer.childId)}
                onOpenSignedForm={
                  fitnessByChild.get(swimmer.childId)?.submissionId
                    ? () => onOpenSignedForm(swimmer.childId)
                    : undefined
                }
                onMarkAttendance={(mark) => onMarkAttendance(swimmer.childId, mark)}
                onLogProgress={() => onLogProgress(swimmer.childId)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
