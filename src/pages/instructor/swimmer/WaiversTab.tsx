import type { InstructorWaiverItem } from '../../../lib/api/instructorStudent'
import { EmptyState, MaterialIcon, StatusBadge } from '../../../components/ui'
import { cn } from '../../../lib/cn'

interface WaiversTabProps {
  waivers: InstructorWaiverItem[]
  onOpenSubmission: (submissionId: string) => void
}

function signedDate(iso: string | null): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export function WaiversTab({ waivers, onOpenSubmission }: WaiversTabProps) {
  const signedCount = waivers.filter((waiver) => waiver.signed).length
  const percent = waivers.length === 0 ? 0 : Math.round((signedCount / waivers.length) * 100)
  const sorted = [...waivers].sort((a, b) => Number(a.signed) - Number(b.signed) || a.title.localeCompare(b.title))

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-slate-100 bg-white p-4 sm:p-5 shadow-sm">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">Seasonal forms & waivers</h2>
          <p className="shrink-0 whitespace-nowrap text-sm text-slate-600">
            <span className="font-semibold text-slate-900">{signedCount}</span> of {waivers.length} signed
          </p>
        </div>
        {waivers.length > 0 ? (
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-label="Forms signed"
            className="mt-3 h-2 overflow-hidden rounded bg-slate-100"
          >
            <div
              className={cn('h-full', percent === 100 ? 'bg-sky-700' : 'bg-sky-700')}
              style={{ width: `${percent}%` }}
            />
          </div>
        ) : null}
      </section>

      {waivers.length === 0 ? (
        <EmptyState
          title="No seasonal forms assigned"
          description="Forms linked to this student's courses will appear here."
        />
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
          {sorted.map((waiver) => {
            const date = signedDate(waiver.signedAt)
            return (
              <li key={waiver.key} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-lg',
                      waiver.signed ? 'bg-emerald-50 text-sky-700' : 'bg-amber-50 text-amber-700',
                    )}
                  >
                    <MaterialIcon name={waiver.signed ? 'task' : 'pending_actions'} size={20} />
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">{waiver.title}</p>
                    <p className="text-sm text-slate-600">
                      {waiver.courseName ?? 'Course not set'}
                      {' · '}
                      {waiver.signed ? (date ? `Signed ${date}` : 'Signed') : 'Waiting for parent signature'}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3 pl-12 sm:pl-0">
                  <StatusBadge tone={waiver.signed ? 'positive' : 'attention'}>{waiver.signed ? 'Signed' : 'Pending'}</StatusBadge>
                  {waiver.submissionId ? (
                    <button
                      type="button"
                      onClick={() => onOpenSubmission(waiver.submissionId!)}
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-sky-700 hover:bg-slate-50"
                    >
                      View signed form
                      <MaterialIcon name="open_in_new" size={16} />
                    </button>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
