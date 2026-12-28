import type { ReactNode } from 'react'
import { PAYMENTS_DEMO } from '../../lib/paymentMode'
import { cn } from '../../lib/cn'
import { MaterialIcon } from '../ui'

export function TestPaymentNotice({ title = 'Demo: test payments only', children, className }: { title?: string; children?: ReactNode; className?: string }) {
  if (!PAYMENTS_DEMO) return null
  return (
    <div role="note" aria-label={title} className={cn('flex min-w-0 items-start gap-3 rounded-xl bg-slate-100 p-4 text-slate-700', className)}>
      <MaterialIcon name="science" size={22} className="shrink-0 text-slate-500" />
      <div className="min-w-0 text-sm leading-relaxed">
        <p className="font-semibold text-slate-900">{title}</p>
        <p>{children ?? 'No real money moves. Use the PayPal test account you were given, not your own PayPal account or card.'}</p>
      </div>
    </div>
  )
}
