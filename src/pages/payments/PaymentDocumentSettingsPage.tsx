import { useStudentWords } from '../../contexts/useStudentWords'
import { DiscardChangesPrompt } from '../../components/instructor/DiscardChangesPrompt'
import { useUnsavedWarning } from '../../components/instructor/useUnsavedWarning'
import { FileInput } from '../../components/ui/FileInput'
import { CheckboxField } from '../../components/ui/CheckboxField'
import { Field } from '../../components/ui/Field'
import { TextArea } from '../../components/ui/TextArea'
import { controlClass } from '../../components/ui/styles'
import { WorkspaceTabs } from '../../components/ui/WorkspaceTabs'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { useEffect, useState } from 'react'
import { PaymentShell } from './PaymentShell'
import { INSTRUCTOR_PAYMENT_SETTINGS_PATH } from '../../lib/appNavigation'
import { AlertMessage, Input, MaterialIcon } from '../../components/ui'
import { useAuth } from '../../hooks/useAuth'
import { fetchDocumentSettings, saveDocumentSettings, uploadReceiptAsset, removeReceiptAsset } from '../../lib/api/billing'
import { fetchInstructorBranding, uploadInstructorLogo } from '../../lib/api/branding'
import { defaultDocumentSettings, type BillingPlan, type BillingWorkspace, type DocumentSettings, type Obligation } from '../../lib/billing'
import type { InstructorBranding } from '../../types/branding'
import { formatAppError } from '../../lib/errors'
import { useBranding } from '../../contexts/BrandingContext'
import { SignatureCanvas } from '../../components/forms/SignatureCanvas'
import { downloadPaymentPdf, printPaymentPdf } from '../../services/paymentPdfService'
import { receiptAssetUrl } from '../../lib/api/billing'
import { buildPaymentDocumentModel } from '../../lib/paymentDocument'
import { PaymentDocumentPreview } from '../../components/payments/PaymentDocumentPreview'
import { useAppPath } from '../../hooks/useAppPath'

type EditorTab = 'identity' | 'business' | 'branding' | 'fields'
const editorTabs: { id: EditorTab; label: string }[] = [
 { id: 'identity', label: 'Identity & labels' }, { id: 'business', label: 'Business & tax' },
 { id: 'branding', label: 'Branding & signature' }, { id: 'fields', label: 'Visible fields' },
]

const samplePayments: { plan: BillingPlan; obligation: Obligation }[] = [
 { plan: { id: 'sample-plan-01', revision: 1, session_date: '2026-12-03', base_price: 45, base_currency: 'USD', effective_amount: 45, currency: 'USD', stages: [], obligations: [] }, obligation: { id: '1a2b3c4d-sample', position: 1, name: 'Sample payment · recorded', amount: 45, currency: 'USD', due_date: '2026-12-03', revision: 1, records: [{ id: 'sample-entry-01', status: 'recorded', note: 'Synthetic example only', actor_id: 'sample-instructor', created_at: '2026-12-03T16:00:00Z' }], events: [], receipts: [] } },
 { plan: { id: 'sample-plan-02', revision: 1, session_date: '2026-12-10', base_price: 45, base_currency: 'USD', effective_amount: 45, currency: 'USD', stages: [], obligations: [] }, obligation: { id: '5e6f7a8b-sample', position: 1, name: 'Sample payment · awaiting provider', amount: 45, currency: 'USD', due_date: '2026-12-10', revision: 1, records: [{ id: 'sample-entry-02', status: 'awaiting_provider', note: 'Synthetic example only', actor_id: 'sample-instructor', created_at: '2026-12-10T16:00:00Z' }], events: [], receipts: [] } },
]
const sampleWorkspace: BillingWorkspace = { id: 'sample-enrollment', childId: 'sample-student', studentName: 'Alex Sample', courseId: 'sample-course', courseName: 'Sample Course', instructorId: 'sample-instructor', timezone: 'America/Mexico_City', enrolledAt: '2026-12-01T12:00:00Z', enrollmentStatus: 'active', basePrice: 45, baseCurrency: 'USD', pricing: null, plans: [], history: [] }
export function PaymentDocumentSettingsPage() {
 const { user } = useAuth(), { refreshBranding } = useBranding()
 const { pathname, search, navigate } = useAppPath()
 const instructorId = user?.id
 const requestedTab = new URLSearchParams(search).get('tab')
 const activeTab: EditorTab = editorTabs.some(tab => tab.id === requestedTab) ? requestedTab as EditorTab : 'identity'
 const words = useStudentWords()
 const [settings, setSettings] = useState<DocumentSettings>(defaultDocumentSettings), [previewKind, setPreviewKind] = useState<'invoice' | 'receipt'>('receipt'), [branding, setBranding] = useState<InstructorBranding | null>(null), [logoPreview, setLogoPreview] = useState<string | null>(null), [signaturePreview, setSignaturePreview] = useState<string | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState(''), [busy, setBusy] = useState(false), [notice, setNotice] = useState(''), [attempt, setAttempt] = useState(0)
 // The settings as last saved, as text. Uploaded files are only deleted once a save stops using them.
 const [baseline, setBaseline] = useState(''), [pendingNavigation, setPendingNavigation] = useState<(() => void) | null>(null)
 const dirty = baseline !== '' && JSON.stringify(settings) !== baseline
 useUnsavedWarning(dirty)
 function confirmNavigation(proceed: () => void) { if (dirty) setPendingNavigation(() => proceed); else proceed() }
 useEffect(() => { let active = true; if (instructorId) void Promise.all([fetchDocumentSettings(instructorId), fetchInstructorBranding(instructorId)]).then(([s,b]) => { if (active) { setSettings(s); setBaseline(JSON.stringify(s)); setBranding(b) } }).catch(e => { if (active) setError(formatAppError(e)) }).finally(() => { if (active) setLoading(false) }); return () => { active = false } }, [instructorId,attempt])
 useEffect(() => { let active = true; void Promise.all([settings.logoPath ? receiptAssetUrl(settings.logoPath) : Promise.resolve(branding?.logoUrl ?? null), settings.signaturePath ? receiptAssetUrl(settings.signaturePath) : Promise.resolve(null)]).then(([logo,signature]) => { if(active) { setLogoPreview(logo ?? branding?.logoUrl ?? null); setSignaturePreview(signature) } }); return () => { active = false } }, [settings.logoPath,settings.signaturePath,branding?.logoUrl])
 async function save() { setBusy(true); setError(''); setNotice(''); try {
  const next = { ...settings, displayName: settings.displayName.trim() }, saved: DocumentSettings = JSON.parse(baseline)
  await saveDocumentSettings(next); setSettings(next); setBaseline(JSON.stringify(next)); setPendingNavigation(null); setNotice('Receipt settings saved.')
  // The save already worked, so a file that cannot be deleted is only left behind.
  for (const key of ['logoPath', 'signaturePath'] as const) if (saved[key] && saved[key] !== next[key]) await removeReceiptAsset(saved[key]).catch(() => undefined)
 } catch (e) { setError(formatAppError(e)) } finally { setBusy(false) } }
 async function asset(kind: 'logo'|'signature', file?: File) { if(!file||!user||busy)return; setBusy(true); setError(''); try { const path=await uploadReceiptAsset(user.id,kind,file); setSettings(s=>({...s,[kind==='logo'?'logoPath':'signaturePath']:path})); setNotice(`${kind==='logo'?'Logo':'Signature'} uploaded. Save settings to apply it.`) } catch(e){setError(formatAppError(e))} finally{setBusy(false)} }
 function clearAsset(kind:'logo'|'signature') { setSettings(s=>({...s,[kind==='logo'?'logoPath':'signaturePath']:''})); setNotice(`${kind==='logo'?'Logo':'Signature'} removed. Save settings to apply it.`) }
 async function logo(file?: File) { if (!file || !user || busy) return; setBusy(true); setError(''); try { setBranding(await uploadInstructorLogo(user.id,file)); await refreshBranding(); setNotice('Shared business logo updated.') } catch (e) { setError(formatAppError(e)) } finally { setBusy(false) } }
 const textFields: [keyof DocumentSettings,string,number][] = [['displayName','Business / display name (blank uses branding)',120],['invoiceTitle','Invoice title',100],['receiptTitle','Receipt / payment record title',100],['amountLabel','Invoice amount label',60],['dueLabel','Due date label',60],['studentLabel',`${words.One} label (blank uses “${words.One}”)`,60]]
 async function sampleDocument(index: number, action: 'download' | 'print') { if (!branding || busy) return; setBusy(true); setError(''); try { const { plan, obligation } = samplePayments[index]; await (action === 'print' ? printPaymentPdf : downloadPaymentPdf)(sampleWorkspace, { ...plan, obligations: [obligation] }, settings, branding, obligation); setNotice('Sample payment document generated. No payment data was saved.') } catch (e) { setError(formatAppError(e)) } finally { setBusy(false) } }
 const previewPlan: BillingPlan = { ...samplePayments[0].plan, effective_amount: 60, obligations: [{ ...samplePayments[0].obligation, amount: 45 }, { ...samplePayments[1].obligation, id: '9c0d1e2f-sample', name: 'Second installment', amount: 15, due_date: '2026-12-10' }] }
 const previewModel = branding ? buildPaymentDocumentModel(sampleWorkspace, previewPlan, settings, branding, previewKind === 'receipt' ? previewPlan.obligations[0] : undefined) : null
 const checks: [keyof DocumentSettings,string][] = [['showLogo','Business logo'],['showStudent',`${words.One} name`],['showCourse','Course and Session'],['showDue','Due dates'],['showReference','Deep Goal and provider references'],['showBasePrice','Course price when billed'],['showSignature','Signature'],['showTaxId','Tax ID'],['showFooter','Footer note']]
 function selectTab(tab: EditorTab) { const params = new URLSearchParams(search); if (tab === 'identity') params.delete('tab'); else params.set('tab', tab); navigate(`${pathname}${params.size ? `?${params}` : ''}`) }
 return <PaymentShell title="Invoice, receipt & PDF settings" backPath={INSTRUCTOR_PAYMENT_SETTINGS_PATH} wideContent confirmNavigation={confirmNavigation}>
 {pendingNavigation && <DiscardChangesPrompt description="Your receipt settings have not been saved." onKeep={() => setPendingNavigation(null)} onDiscard={pendingNavigation} />}
 {error && <AlertMessage>{error}</AlertMessage>}
 {loading ? <SkeletonRows count={3} label="Loading document settings…" /> : !branding ? <Button onClick={() => { setLoading(true); setError(''); setAttempt(n=>n+1) }}>Retry loading settings</Button> : <form onSubmit={e => { e.preventDefault(); void save() }}>
  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
   <div className="min-w-0"><p className="text-sm text-slate-600">The preview updates before you save.</p></div>
   <div className="grid w-full gap-2 sm:flex sm:w-auto"><Button type="button" variant="secondary" disabled={busy} onClick={()=>setSettings(defaultDocumentSettings)}>Reset to default</Button><Button disabled={busy} type="submit">{busy ? 'Saving…' : 'Save receipt settings'}</Button></div>
  </div>
  <div className="grid items-start gap-5 lg:grid-cols-12">
   <div className="flex min-w-0 flex-col gap-4 lg:col-span-7">
    <WorkspaceTabs id="receipt-tab" label="Receipt editor sections" items={editorTabs} active={activeTab}
      onSelect={selectTab} className="grid-cols-2 sm:grid-cols-4" />

    <section role="tabpanel" id="receipt-tab-panel" aria-labelledby={`receipt-tab-${activeTab}`}>
     {activeTab==='identity' && <>
      <h2 className="font-bold text-slate-900">Document identity and labels</h2><p className="mt-1 text-sm text-slate-600">Leave the business name blank to use your branding.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{textFields.map(([key,label,max]) => <Input key={key} label={label} maxLength={max} value={String(settings[key])} placeholder={key === 'displayName' ? branding.businessName : key === 'studentLabel' ? words.One : undefined} required={key !== 'displayName' && key !== 'studentLabel'} onChange={e=>setSettings(s=>({...s,[key]:e.target.value}))} />)}</div>
      <div className="mt-5 grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2">
       <Input label="Receipt prefix" value={settings.receiptPrefix} maxLength={20} onChange={e=>setSettings(s=>({...s,receiptPrefix:e.target.value}))} />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
       <Field id="receipt-page-size" label="Page size"><select id="receipt-page-size" value={settings.pageSize} onChange={e=>setSettings(s=>({...s,pageSize:e.target.value as 'letter'|'a4'}))} className={controlClass}><option value="letter">Letter</option><option value="a4">A4</option></select></Field>
       <Field id="receipt-date-format" label="Date format"><select id="receipt-date-format" value={settings.dateFormat} onChange={e=>setSettings(s=>({...s,dateFormat:e.target.value}))} className={controlClass}><option value="medium">Medium (Dec 3, 2026)</option><option value="short">Short (12/03/2026)</option><option value="long">Long (December 3, 2026)</option></select></Field>
       <Input label="Locale" value={settings.locale} maxLength={40} onChange={e=>setSettings(s=>({...s,locale:e.target.value}))} />
       <TextArea label="Thank-you note" rows={2} maxLength={500} value={settings.contact} onChange={e=>setSettings(s=>({...s,contact:e.target.value}))} />
       <TextArea label="Footer / return policy" className="sm:col-span-2" rows={3} maxLength={1000} value={settings.footer} onChange={e=>setSettings(s=>({...s,footer:e.target.value}))} />
      </div>
     </>}

     {activeTab==='business' && <>
      <h2 className="font-bold text-slate-900">Business profile and tax details</h2><p className="mt-1 text-sm text-slate-600">Printed on exported documents.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{([['legalName','Legal name'],['addressLine1','Address line 1'],['addressLine2','Address line 2'],['city','City'],['region','State / region'],['postalCode','Postal code'],['country','Country'],['phone','Phone'],['email','Email'],['website','Website'],['taxIdLabel','Tax ID label'],['taxId','Tax ID / RFC / VAT']] as const).map(([key,label])=><Input key={key} label={label} maxLength={160} value={String(settings[key])} onChange={e=>setSettings(s=>({...s,[key]:e.target.value,...(key==='taxId'&&!s.taxId.trim()&&e.target.value.trim()?{showTaxId:true}:{})}))} />)}</div>
     </>}

     {activeTab==='branding' && <>
      <h2 className="font-bold text-slate-900">Branding and signature</h2><p className="mt-1 text-sm text-slate-600">A receipt logo replaces your instructor logo on documents.</p>
      <div className="mt-4 flex flex-col gap-2 rounded-xl bg-surface-container p-4 text-sm">
       {branding.logoUrl ? <img src={branding.logoUrl} alt="Current instructor logo" className="h-20 w-40 rounded-lg bg-white p-2 object-contain" /> : <span className="flex h-20 w-40 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-xs font-medium text-slate-500">No instructor logo</span>}
       <FileInput label="Instructor logo" disabled={busy} accept="image/png,image/jpeg,image/webp" onChange={file => void logo(file)} />
       <span className="text-xs font-normal text-slate-600">PNG, JPG or WebP, up to 2 MB. This private logo is shared with your instructor branding.</span>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
       <div className="flex min-w-0 flex-col gap-2 rounded-xl bg-surface-container p-4 text-sm">
        {logoPreview ? <img src={logoPreview} alt="Current receipt logo" className="h-20 w-40 rounded-lg bg-white p-2 object-contain" /> : <span className="flex h-20 w-40 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-xs font-medium text-slate-500">Uses instructor logo</span>}
        <FileInput label="Receipt logo override" disabled={busy} accept="image/png,image/jpeg,image/svg+xml" onChange={file => void asset('logo', file)} />
        <span className="text-xs font-normal text-slate-600">PNG, JPG or SVG, up to 2 MB. Save settings to apply changes.</span>
        <Button type="button" variant="secondary" disabled={busy||!settings.logoPath} onClick={()=>clearAsset('logo')}>Remove receipt logo override</Button>
       </div>
       <div className="flex min-w-0 flex-col gap-4 rounded-xl bg-surface-container p-4">
        <Field id="receipt-accent" label="Accent color"><input id="receipt-accent" type="color" value={settings.accentColor} onChange={e=>setSettings(s=>({...s,accentColor:e.target.value}))} className={controlClass} /></Field>
        <Input label="Printed signer name" value={settings.signerName} maxLength={120} onChange={e=>setSettings(s=>({...s,signerName:e.target.value}))} />
        <Input label="Signer title" value={settings.signerTitle} maxLength={120} onChange={e=>setSettings(s=>({...s,signerTitle:e.target.value}))} />
       </div>
      </div>
      <div className="mt-4 grid gap-3 rounded-xl bg-sky-50 p-4">
       <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">Receipt signature</p><Button type="button" variant="ghost" disabled={busy||!settings.signaturePath} onClick={()=>clearAsset('signature')}>Remove saved signature</Button></div>
       <div className="flex flex-wrap items-center gap-3 rounded-lg bg-white p-3">
        {signaturePreview ? <img src={signaturePreview} alt="Saved receipt signature" className="max-h-16 max-w-48 object-contain" /> : <p className="text-sm text-slate-600">No signature image saved.</p>}
        <FileInput label="Upload signature image" accept="image/png" disabled={busy} onChange={file => void asset('signature', file)} />
        <span className="text-xs text-slate-600">PNG up to 2 MB. Save receipt settings to keep it on future documents.</span>
       </div>
       <p className="text-xs text-slate-600">Or draw a signature below. The latest uploaded or drawn signature is used.</p>
       <SignatureCanvas label="Draw a receipt signature" hint="Draw business signature" signerName={settings.signerName} onChange={value=>{if(value&&user){const raw=atob(value.split(',')[1]), bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));void asset('signature',new File([bytes],'signature.png',{type:'image/png'}))}}}/>
      </div>
     </>}

     {activeTab==='fields' && <>
      <h2 className="font-bold text-slate-900">Visible document fields</h2>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">{checks.map(([key,label])=><CheckboxField key={key} className="flex min-h-11 items-center gap-3 rounded-lg bg-surface-container px-3 text-sm"
        checked={Boolean(settings[key])} onChange={checked=>setSettings(s=>({...s,[key]:checked}))}>{label}</CheckboxField>)}</div>
      <p className="mt-3 text-xs text-slate-500">Amounts and payment status always show.</p>
     </>}
    </section>

   </div>

   <aside className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-20 lg:col-span-5 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
    <section className="rounded-2xl bg-sky-50 p-4 sm:p-5">
     <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold text-slate-900">Live document preview</h2>
      <div role="group" aria-label="Preview document type" className="inline-flex rounded-xl bg-white p-1">
       <Button type="button" variant={previewKind==='invoice'?'primary':'ghost'} className="min-h-11 rounded-lg px-3 text-xs" onClick={()=>setPreviewKind('invoice')}>Invoice</Button>
       <Button type="button" variant={previewKind==='receipt'?'primary':'ghost'} className="min-h-11 rounded-lg px-3 text-xs" onClick={()=>setPreviewKind('receipt')}>Payment record</Button>
      </div>
     </div>
     {previewModel && <div className="mt-4"><PaymentDocumentPreview model={previewModel} logoUrl={logoPreview} signatureUrl={signaturePreview} /></div>}
    </section>
    <section aria-label="Try sample payment receipts" className="flat-section">
     <h2 className="font-semibold text-slate-900">Try sample payment receipts</h2><p className="mt-1 text-sm text-slate-600">Example records, never saved as real payments.</p>
     <div className="mt-3 divide-y divide-slate-200">{samplePayments.map(({ plan, obligation }, index) => <div key={obligation.id} className="flex flex-col gap-3 py-3 first:pt-0 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold">{obligation.name}</p><p className="text-sm text-slate-600">Alex Sample · {plan.session_date} · $45.00 USD</p></div><div className="flex flex-wrap gap-2"><Button type="button" variant="secondary" disabled={busy} onClick={()=>void sampleDocument(index,'download')}><MaterialIcon name="download" size={18}/>Download PDF</Button><Button type="button" variant="secondary" disabled={busy} onClick={()=>void sampleDocument(index,'print')}><MaterialIcon name="print" size={18}/>Print</Button></div></div>)}</div>
     <p className="mt-2 text-xs text-slate-600">Includes your unsaved changes.</p>
    </section>
   </aside>
  </div>
  {notice && <p role="status" className="mt-4 text-sm text-sky-800">{notice}</p>}
 </form>}
 </PaymentShell>
}
