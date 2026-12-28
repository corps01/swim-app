import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { useAuth } from '../../hooks/useAuth'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { useEffect, useState } from 'react'
import { PaymentShell } from './PaymentShell'
import { AlertMessage, EmptyState, MaterialIcon, SectionCard } from '../../components/ui'
import { ReceiptActions } from '../../components/payments/ReceiptActions'
import { useBillingWorkspace } from '../../hooks/useBillingWorkspace'
import { useAppPath } from '../../hooks/useAppPath'
import { fetchDocumentSettings } from '../../lib/api/billing'
import { fetchInstructorBranding } from '../../lib/api/branding'
import { defaultDocumentSettings, money, providerLabel, recordedLabel, type DocumentSettings, type Obligation } from '../../lib/billing'
import type { InstructorBranding } from '../../types/branding'
import { downloadPaymentPdf, printPaymentPdf } from '../../services/paymentPdfService'
import { formatDateOnlyForDisplay } from '../../lib/dateOnly'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
export function PaymentDocumentsPage({ id }: { id: string }) {
 const { isInstructor } = useAuth()
 const { row, loading, error, reload } = useBillingWorkspace(id), { search } = useAppPath()
 const [config,setConfig] = useState<{ settings: DocumentSettings; branding: InstructorBranding } | null>(null), [problem,setProblem] = useState(''), [busy,setBusy] = useState(false), [attempt,setAttempt] = useState(0)
 const planId = new URLSearchParams(search).get('plan'), plan = row?.plans.find(p=>p.id===planId)
 const [configRow, setConfigRow] = useState<typeof row>()
 if (configRow !== row) {
   setConfigRow(row)
   setConfig(null)
   setProblem('')
 }
 useEffect(()=>{ let active=true; if(row) void Promise.all([fetchDocumentSettings(row.instructorId),fetchInstructorBranding(row.instructorId)]).then(([settings,branding])=>{ if(active)setConfig({settings,branding}) }).catch(e=>{ if(active)setProblem(formatAppError(e)) }); return ()=>{active=false} },[row,attempt])
 async function exportDocument(action: 'download' | 'print', receipt?: Obligation) { if(!row||!plan||!config||busy)return; setBusy(true); setProblem(''); try {await (action === 'print' ? printPaymentPdf : downloadPaymentPdf)(row,plan,config.settings,config.branding,receipt)} catch(e){setProblem(formatAppError(e))}finally{setBusy(false)} }
 const s=config?.settings ?? defaultDocumentSettings
 return <PaymentShell title="Invoice & receipt downloads">
 {loading ? <SkeletonRows count={3} label="Loading payment documents…" /> : error ? <><AlertMessage>{isInstructor ? error : parentErrorMessage(error)}</AlertMessage><Button onClick={reload}>Retry</Button></> : !row || !plan ? <EmptyState title="Invoice unavailable" description="Open a saved Session plan from Payment center to download its documents. Unrelated family documents are not accessible." /> : <>
 {problem && <><AlertMessage>{isInstructor ? problem : parentErrorMessage(problem)}</AlertMessage>{!config && <Button variant="secondary" onClick={()=>{setProblem('');setAttempt(n=>n+1)}}>Retry document settings</Button>}</>}
 {!config ? !problem && <SkeletonRows count={3} label="Loading document presentation…" /> : <>
 <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={()=>void exportDocument('download')}><MaterialIcon name="download" size={18}/>{busy ? 'Preparing document…' : 'Download invoice PDF'}</Button><Button variant="secondary" disabled={busy} onClick={()=>void exportDocument('print')}><MaterialIcon name="print" size={18}/>Print invoice</Button></div>
 <SectionCard title={s.invoiceTitle} icon="description" description="Invoice preview · saved financial amounts, current document presentation">
 <div className="mt-4 flex flex-col gap-3 text-sm">{s.showLogo && config.branding.logoUrl && <img src={config.branding.logoUrl} alt="Business logo" className="size-16 object-contain" onError={e=>{e.currentTarget.style.display='none'}} />}<h3 className="text-xl font-bold">{s.displayName || config.branding.businessName}</h3>{s.contact && <p className="whitespace-pre-wrap break-words">{s.contact}</p>}{s.showStudent && <p>{s.studentLabel}: {row.studentName}</p>}{s.showCourse && <p>Course: {row.courseName} · Session on {formatDateOnlyForDisplay(plan.session_date)}</p>}{s.showBasePrice && <p>Course base at issue: {money(plan.base_price,plan.base_currency)}</p>}<p>Student effective amount at issue: <strong>{money(plan.effective_amount,plan.currency)}</strong></p>
 {plan.obligations.map(o=><div key={o.id} className="rounded-xl bg-slate-50 p-4"><strong>{o.name} · {s.amountLabel}: {money(o.amount,o.currency)}</strong>{s.showDue && <p className="mt-1">{s.dueLabel}: {formatDateOnlyForDisplay(o.due_date)}</p>}<p className="mt-2">{recordedLabel(o)}</p><p>{providerLabel(o)}</p>{s.showReference && o.events.map(v=><p key={v.id} className="break-words text-xs text-slate-500">{v.provider} · {v.reference}</p>)}</div>)}
 <p className="text-xs text-slate-500">Payments take place outside Deep Goal. Instructor records and attached receipts do not verify provider settlement. A payment record PDF states the recorded and provider statuses separately.</p>{s.showReference && <p className="break-all text-xs text-slate-500">Invoice reference {plan.id.slice(0,8).toUpperCase()} · dates in {row.timezone}</p>}{s.footer && <p className="whitespace-pre-wrap break-words">{s.footer}</p>}
 </div></SectionCard>
 <SectionCard title={s.receiptTitle} icon="receipt_long" description="Print or download each stage’s saved payment record and attached provider receipts.">
 <p className="mt-3 text-sm text-slate-600">Generated payment records show instructor records and provider statuses separately. They are not provider-issued receipts.</p>
 <div className="mt-4 divide-y divide-slate-100">{plan.obligations.map(o=><section key={o.id} aria-label={`Payment documents · ${o.name}`} className="space-y-3 py-4 first:pt-0">
 <h3 className="font-semibold">{o.name} · {money(o.amount,o.currency)}</h3>
 <div className="flex flex-wrap gap-2"><Button variant="secondary" disabled={busy} onClick={()=>void exportDocument('download',o)}><MaterialIcon name="download" size={18}/>Download payment record PDF · {o.name}</Button><Button variant="secondary" disabled={busy} aria-label={`Print payment record · ${o.name}`} onClick={()=>void exportDocument('print',o)}><MaterialIcon name="print" size={18}/>Print payment record</Button></div>
 {o.receipts.map(receipt=><ReceiptActions key={receipt.id} receipt={receipt} disabled={busy}/>)}
 </section>)}</div>
 </SectionCard>
 </>}
 </>}
 </PaymentShell>
}
