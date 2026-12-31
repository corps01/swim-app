import { useLoaded } from '../../../hooks/useLoaded'
import { fetchFamilyPreview } from '../../../lib/api/families'
import { formatAppError } from '../../../lib/errors'
import { OutcomeRow } from '../../parent/schedule/OutcomeRow'
import { RequestCard } from '../../parent/schedule/RequestCard'
import { SessionList } from '../../parent/schedule/SessionList'
import { FamilyPayments } from '../../payments/FamilyPayments'
import { AlertMessage, SectionCard } from '../../ui'
import { ActionButton } from '../../ui/ActionButton'
import { SkeletonRows } from '../../ui/LoadingSkeleton'
import { FamilyBalances } from './FamilyBalances'

const nothing = () => {}

/** The family's own components and data, with every control turned off. */
export function FamilyPreview({ parentId }: { parentId: string }) {
  const { data, error, loading, reload } = useLoaded(parentId, () => fetchFamilyPreview(parentId))
  if (error) return <div className="grid justify-items-start gap-2"><AlertMessage>{formatAppError(error)}</AlertMessage><ActionButton variant="secondary" onClick={reload}>Retry</ActionButton></div>
  if (!data) return <SkeletonRows label="Loading what the family sees" count={4} />
  return <div className="grid min-w-0 gap-5">
    <p className="rounded-xl bg-slate-100 px-4 py-3 text-sm"><strong>Read only.</strong> Bookings and payments with you. Entry codes are left out.</p>
    <fieldset disabled aria-label="What the family sees" className="grid min-w-0 gap-6 [&_button:disabled:not(.interactive-card)]:opacity-50 [&_button:disabled]:cursor-default">
      <SectionCard title="Sessions in the next 4 weeks" count={data.sessions.length}>{data.sessions.length ? <SessionList sessions={data.sessions} onNavigate={nothing} /> : <p className="text-sm text-slate-600">No Sessions in the next 4 weeks.</p>}</SectionCard>
      {data.requests.length > 0 && <SectionCard title="Requests"><div className="flat-list">{data.requests.map(request => <RequestCard key={request.id} request={request} onChanged={nothing} />)}</div></SectionCard>}
      {data.outcomes.length > 0 && <SectionCard title="Cancelled and missed"><div className="flat-list">{data.outcomes.map(outcome => <OutcomeRow key={outcome.id} outcome={outcome} />)}</div></SectionCard>}
      <div className="flat-section grid min-w-0 gap-6"><FamilyPayments bookings={data.bookings} payments={data.payments} refresh={nothing} refreshing={loading} open={nothing}
        plans={<section className="min-w-0"><h2 className="mb-3 text-xl font-bold">Session plans</h2><FamilyBalances family plans={data.plans} bookings={[]} payments={[]} /></section>} /></div>
    </fieldset>
  </div>
}
