import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { timeZoneLabel } from '../../lib/timeZone/calendar'
import { useLoaded } from '../../hooks/useLoaded'
import { fetchSessionOutcomes } from '../../lib/api/schedule'
import { cancelledSession } from '../../lib/sessionBilling'
import { billingEnrollmentPath, INSTRUCTOR_PAYMENTS_PATH, PARENT_PAYMENTS_PATH } from '../../lib/appNavigation'
import { buildPaymentDocumentModel } from '../../lib/paymentDocument'
import { PaymentDocumentPreview } from '../../components/payments/PaymentDocumentPreview'
import { CancelledSessionNote } from '../../components/payments/CancelledSessionNote'
import { useAuth } from '../../hooks/useAuth'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { useEffect, useState } from 'react'
import { PaymentShell } from './PaymentShell'
import { AlertMessage, EmptyState, MaterialIcon, SectionCard } from '../../components/ui'
import { ReceiptActions } from '../../components/payments/ReceiptActions'
import { useBillingWorkspace } from '../../hooks/useBillingWorkspace'
import { useAppPath } from '../../hooks/useAppPath'
import { fetchDocumentSettings, receiptAssetUrl } from '../../lib/api/billing'
import { fetchInstructorBranding } from '../../lib/api/branding'
import { defaultDocumentSettings, allRecorded, familyPaymentStatus, money, providerLabel, recordedLabel, type DocumentSettings, type Obligation } from '../../lib/billing'
import type { InstructorBranding } from '../../types/branding'
import { downloadPaymentPdf, printPaymentPdf } from '../../services/paymentPdfService'
import { formatDateOnlyForDisplay } from '../../lib/dateOnly'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
export function PaymentDocumentsPage({ id }: { id: string }) {
 const { isInstructor } = useAuth()
 const { row, loading, error, reload } = useBillingWorkspace(id), { search, navigate } = useAppPath()
 const [config,setConfig] = useState<{ settings: DocumentSettings; branding: InstructorBranding; logoUrl: string | null; signatureUrl: string | null } | null>(null), [problem,setProblem] = useState(''), [busy,setBusy] = useState(false), [attempt,setAttempt] = useState(0)
 const planId = new URLSearchParams(search).get('plan'), plan = row?.plans.find(p=>p.id===planId)
 const [configRow, setConfigRow] = useState<typeof row>()
 if (configRow !== row) {
   setConfigRow(row)
   setConfig(null)
   setProblem('')
 }
 useEffect(()=>{ let active=true; if(row) void Promise.all([fetchDocumentSettings(row.instructorId),fetchInstructorBranding(row.instructorId)]).then(async([settings,branding])=>{
   const [logo,signatureUrl]=await Promise.all([settings.logoPath,settings.signaturePath].map(path=>path?receiptAssetUrl(path):null))
   if(active)setConfig({settings,branding,logoUrl:logo??branding.logoUrl,signatureUrl})
 }).catch(e=>{ if(active)setProblem(formatAppError(e)) }); return ()=>{active=false} },[row,attempt])
 async function exportDocument(action: 'download' | 'print', receipt?: Obligation) { if(!row||!plan||!config||busy)return; setBusy(true); setProblem(''); try {await (action === 'print' ? printPaymentPdf : downloadPaymentPdf)(row,plan,config.settings,config.branding,receipt)} catch(e){setProblem(formatAppError(e))}finally{setBusy(false)} }
 const s=config?.settings ?? defaultDocumentSettings
 const model=row&&plan&&config?buildPaymentDocumentModel(row,plan,s,config.branding):null
 const { data: outcomes=[] }=useLoaded(row?.childId ?? null,()=>fetchSessionOutcomes({childId:row?.childId}))
 const cancelled=row&&plan&&cancelledSession(outcomes,row.courseId,plan.session_date)
 return <PaymentShell title="Invoice & receipt downloads">
 {loading ? <SkeletonRows count={3} label="Loading payment documents…" /> : error ? <><AlertMessage>{isInstructor ? error : parentErrorMessage(error)}</AlertMessage><Button onClick={reload}>Retry</Button></> : !row || !plan ? <EmptyState title="Invoice unavailable" description="Choose a Session plan to see its invoice." action={<Button onClick={()=>navigate(row ? billingEnrollmentPath(id,isInstructor) : isInstructor ? INSTRUCTOR_PAYMENTS_PATH : PARENT_PAYMENTS_PATH)}>{row ? 'See Session plans' : 'Open Payments'}</Button>} /> : <>
 {problem && <><AlertMessage>{isInstructor ? problem : parentErrorMessage(problem)}</AlertMessage>{!config && <Button variant="secondary" onClick={()=>{setProblem('');setAttempt(n=>n+1)}}>Retry document settings</Button>}</>}
 {!config ? !problem && <SkeletonRows count={3} label="Loading document presentation…" /> : <>
 <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={()=>void exportDocument('download')}><MaterialIcon name="download" size={18}/>{busy ? 'Preparing document…' : 'Download invoice PDF'}</Button><Button variant="secondary" disabled={busy} onClick={()=>void exportDocument('print')}><MaterialIcon name="print" size={18}/>Print invoice</Button></div>
 {model && <SectionCard title={s.invoiceTitle} icon="description" description="Invoice preview">
 {cancelled && <div className="-mt-2 mb-4"><CancelledSessionNote outcome={cancelled} billed={plan.stages.length > 0 && !allRecorded(plan.obligations)}/></div>}
 <PaymentDocumentPreview model={model} logoUrl={config.logoUrl} signatureUrl={config.signatureUrl}/>
 <div className="mt-6 flex flex-col gap-3 text-sm">
 {plan.obligations.map(o=><div key={o.id} className="flat-row"><strong>{o.name} · {money(o.amount,o.currency)}</strong>{s.showDue && <p className="mt-1">{s.dueLabel}: {formatDateOnlyForDisplay(o.due_date)}</p>}{isInstructor ? <><p className="mt-1">{recordedLabel(o)}</p><p>{providerLabel(o)}</p></> : <p className="mt-1">{familyPaymentStatus(o,row.timezone).label}</p>}{s.showReference && o.events.map(v=><p key={v.id} className="break-words text-xs text-slate-500">{v.provider} · {v.reference}</p>)}</div>)}
 <p className="text-xs text-slate-500">Payments take place outside Deep Goal. Instructor records and attached receipts do not verify provider settlement. A payment record PDF states the recorded and provider statuses separately.</p>{s.showReference && <p className="break-all text-xs text-slate-500">Invoice reference {plan.id.slice(0,8).toUpperCase()} · dates in {timeZoneLabel(row.timezone)}</p>}
 </div></SectionCard>}
 <SectionCard title={s.receiptTitle} icon="receipt_long">
 <p className="mt-3 text-sm text-slate-600">These are not provider-issued receipts.</p>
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
