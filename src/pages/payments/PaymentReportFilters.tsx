import { ActionButton as Button } from '../../components/ui/ActionButton'
import { Field, MaterialIcon, SectionCard } from '../../components/ui'
import { controlClass } from '../../components/ui/styles'
import type { BillingWorkspace } from '../../lib/billing'

type Props = {
  rows: BillingWorkspace[]
  students: Set<string>
  from: string
  through: string
  rangeError?: string
  onStudentChange: (id: string, selected: boolean) => void
  onDateChange: (key: 'from' | 'through', value: string) => void
  onClear: () => void
}

export function PaymentReportFilters({ rows, students, from, through, rangeError, onStudentChange, onDateChange, onClear }: Props) {
  const choices = new Map<string, { name: string; courses: Set<string> }>()
  for (const row of rows) {
    const choice = choices.get(row.childId) ?? { name: row.studentName, courses: new Set<string>() }
    choice.courses.add(row.courseName)
    choices.set(row.childId, choice)
  }
  const sorted = [...choices].sort(([, a], [, b]) => a.name.localeCompare(b.name))

  return (
    <SectionCard
      title="Report filters"
      description="Choose students and filter installments by their due date."
      action={(students.size > 0 || from || through) && <Button variant="ghost" onClick={onClear}>Clear filters</Button>}
    >
      <div className="grid items-start gap-3 md:grid-cols-3">
        <details className="group min-w-0">
          <summary className="cursor-pointer rounded text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden list-none">
            <span className="block text-label-md text-on-surface">Students</span>
            <span className="mt-1.5 flex min-h-[52px] items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3.5">
              {students.size ? `${students.size} selected` : 'All students'}
              <MaterialIcon name="expand_more" size={18} className="group-open:rotate-180" />
            </span>
          </summary>
          <fieldset className="mt-1 max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white px-3">
            <legend className="sr-only">Choose students</legend>
            {sorted.map(([id, choice]) => (
              <label key={id} className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-slate-100 py-2 last:border-0">
                <input type="checkbox" checked={students.has(id)} onChange={event => onStudentChange(id, event.target.checked)} className="size-4 shrink-0 accent-primary" />
                <span className="min-w-0 break-words text-sm">
                  {choice.name}
                  <span className="block text-xs text-slate-600">{[...choice.courses].join(', ')}</span>
                </span>
              </label>
            ))}
          </fieldset>
        </details>
        <Field id="payment-report-from" label="Due from">
          <input id="payment-report-from" type="date" value={from} onChange={event => onDateChange('from', event.target.value)} className={`${controlClass} min-w-0`} />
        </Field>
        <Field id="payment-report-through" label="Due through" error={rangeError}>
          <input id="payment-report-through" type="date" value={through} onChange={event => onDateChange('through', event.target.value)} aria-invalid={Boolean(rangeError)} aria-describedby={rangeError ? 'payment-report-through-error' : undefined} className={`${controlClass} min-w-0`} />
        </Field>
      </div>
    </SectionCard>
  )
}
