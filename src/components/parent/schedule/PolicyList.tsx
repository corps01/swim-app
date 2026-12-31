import type { CoursePolicy } from '../../../lib/api/schedule'
import { policyLines } from '../../../lib/scheduleText'

export function PolicyList({ policy }: { policy: CoursePolicy }) {
  return <dl className="grid gap-1.5 text-sm">
    {policyLines(policy).map(line => <div key={line.label} className="flex flex-wrap justify-between gap-x-4">
      <dt className="text-on-surface-variant">{line.label}</dt><dd className="font-semibold">{line.value}</dd>
    </div>)}
  </dl>
}
