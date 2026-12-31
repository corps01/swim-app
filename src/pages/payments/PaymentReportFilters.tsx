import { useStudentWords } from '../../contexts/useStudentWords'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { Field, Popup, SectionCard } from '../../components/ui'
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
  const words = useStudentWords()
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
      action={(students.size > 0 || from || through) && <Button variant="ghost" onClick={onClear}>Clear filters</Button>}
    >
      <div className="grid items-start gap-3 md:grid-cols-3">
        <div className="min-w-0">
          <span id="payment-report-students" className="block text-label-md text-on-surface">{words.Many}</span>
          <Popup title={`Choose ${words.many}`} description="Leave all unchecked to include everyone."
            trigger={open => <button type="button" onClick={open} aria-describedby="payment-report-students" className="mt-1.5 flex min-h-[52px] w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-left text-sm font-medium hover:bg-slate-50">
              {students.size ? `${students.size} selected` : `All ${words.many}`}<span className="font-semibold text-sky-800">Choose</span>
            </button>}>
            {close => <>
              <fieldset className="min-w-0">
            <legend className="sr-only">Choose {words.many}</legend>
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
              <Button className="mt-4 w-full" onClick={close}>Done</Button>
            </>}
          </Popup>
        </div>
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
