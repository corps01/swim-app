import { useEffect, useState } from 'react'
import { useAppPath } from '../../hooks/useAppPath'
import { fetchOpenBilling } from '../../lib/api/billing'
import { INSTRUCTOR_BILLING_REVIEWS_PATH } from '../../lib/appNavigation'
import { MaterialIcon, StatusBadge } from '../ui'

/** Row on instructor Payments with the number of refunds, decisions and unused credits still open. */
export function BillingReviewLink() {
  const { navigate } = useAppPath()
  const [open, setOpen] = useState<number | null>()
  useEffect(() => {
    let current = true
    fetchOpenBilling().then(rows => { if (current) setOpen(rows.length) }).catch(() => { if (current) setOpen(null) })
    return () => { current = false }
  }, [])
  return <div className="border-t border-border pt-3"><button type="button" onClick={() => navigate(INSTRUCTOR_BILLING_REVIEWS_PATH)}
    className="flex min-h-14 w-full items-center gap-3 rounded-lg text-left hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
    <MaterialIcon name="currency_exchange" size={20} className="shrink-0 text-slate-500"/>
    <span className="min-w-0 flex-1 font-bold">Session refunds and reviews</span>
    {open === undefined ? <span className="text-sm text-slate-500">Checking…</span> : open === null ? <span className="text-sm text-slate-600">Count unavailable</span>
      : <StatusBadge tone={open ? 'attention' : 'neutral'}>{open ? `${open} open` : 'None open'}</StatusBadge>}
    <MaterialIcon name="chevron_right" size={20} className="shrink-0 text-slate-500"/>
  </button></div>
}
