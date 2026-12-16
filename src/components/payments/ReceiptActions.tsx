import { useState } from 'react'
import { fetchReceiptFile } from '../../lib/api/billing'
import type { Receipt } from '../../lib/billing'
import { useAuth } from '../../hooks/useAuth'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import { exportReceipt } from '../../services/receiptPdfService'
import { AlertMessage, MaterialIcon } from '../ui'
import { ActionButton as Button } from '../ui/ActionButton'

export function ReceiptActions({ receipt, disabled = false }: { receipt: Receipt; disabled?: boolean }) {
  const { isInstructor } = useAuth()
  const [busy, setBusy] = useState<'download' | 'print' | null>(null)
  const [error, setError] = useState('')
  async function run(action: 'download' | 'print') {
    if (busy || disabled) return
    setBusy(action); setError('')
    try { await exportReceipt(await fetchReceiptFile(receipt), receipt, action) }
    catch (problem) { setError(formatAppError(problem)) }
    finally { setBusy(null) }
  }
  return <div className="min-w-0 space-y-2 rounded-xl border border-slate-200 p-3">
    <p className="break-words text-sm font-semibold text-slate-900">{receipt.name}</p>
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" disabled={disabled || Boolean(busy)} aria-label={`Download receipt PDF · ${receipt.name}`} onClick={() => void run('download')}><MaterialIcon name="download" size={18}/>{busy === 'download' ? 'Preparing PDF…' : 'Download PDF'}</Button>
      <Button variant="secondary" disabled={disabled || Boolean(busy)} aria-label={`Print receipt · ${receipt.name}`} onClick={() => void run('print')}><MaterialIcon name="print" size={18}/>{busy === 'print' ? 'Preparing print…' : 'Print'}</Button>
    </div>
    {error && <AlertMessage>{isInstructor ? error : parentErrorMessage(error)}</AlertMessage>}
  </div>
}
