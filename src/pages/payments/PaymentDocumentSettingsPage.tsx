import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { useEffect, useRef, useState } from 'react'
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
 { plan: { id: 'sample-plan-01', revision: 1, session_date: '2026-12-03', base_price: 45, base_currency: 'USD', effective_amount: 45, currency: 'USD', stages: [], obligations: [] }, obligation: { id: 'sample-record-01', position: 1, name: 'Sample payment · recorded', amount: 45, currency: 'USD', due_date: '2026-12-03', revision: 1, records: [{ id: 'sample-entry-01', status: 'recorded', note: 'Synthetic example only', actor_id: 'sample-instructor', created_at: '2026-12-03T16:00:00Z' }], events: [], receipts: [] } },
 { plan: { id: 'sample-plan-02', revision: 1, session_date: '2026-12-10', base_price: 45, base_currency: 'USD', effective_amount: 45, currency: 'USD', stages: [], obligations: [] }, obligation: { id: 'sample-record-02', position: 1, name: 'Sample payment · awaiting provider', amount: 45, currency: 'USD', due_date: '2026-12-10', revision: 1, records: [{ id: 'sample-entry-02', status: 'awaiting_provider', note: 'Synthetic example only', actor_id: 'sample-instructor', created_at: '2026-12-10T16:00:00Z' }], events: [], receipts: [] } },
]
const sampleWorkspace: BillingWorkspace = { id: 'sample-enrollment', childId: 'sample-student', studentName: 'Alex Sample (Demo)', courseId: 'sample-course', courseName: 'Sample Course', instructorId: 'sample-instructor', timezone: 'America/Mexico_City', enrolledAt: '2026-12-01T12:00:00Z', enrollmentStatus: 'active', basePrice: 45, baseCurrency: 'USD', pricing: null, plans: [], history: [] }
export function PaymentDocumentSettingsPage() {
 const { user } = useAuth(), { refreshBranding } = useBranding()
 const { pathname, search, navigate } = useAppPath()
 const logoInput = useRef<HTMLInputElement>(null)
 const signatureInput = useRef<HTMLInputElement>(null)
 const instructorId = user?.id
 const requestedTab = new URLSearchParams(search).get('tab')
 const activeTab: EditorTab = editorTabs.some(tab => tab.id === requestedTab) ? requestedTab as EditorTab : 'identity'
 const [settings, setSettings] = useState<DocumentSettings>(defaultDocumentSettings), [previewKind, setPreviewKind] = useState<'invoice' | 'receipt'>('receipt'), [branding, setBranding] = useState<InstructorBranding | null>(null), [logoPreview, setLogoPreview] = useState<string | null>(null), [signaturePreview, setSignaturePreview] = useState<string | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState(''), [busy, setBusy] = useState(false), [notice, setNotice] = useState(''), [attempt, setAttempt] = useState(0)
 useEffect(() => { let active = true; if (instructorId) void Promise.all([fetchDocumentSettings(instructorId), fetchInstructorBranding(instructorId)]).then(([s,b]) => { if (active) { setSettings(s); setBranding(b) } }).catch(e => { if (active) setError(formatAppError(e)) }).finally(() => { if (active) setLoading(false) }); return () => { active = false } }, [instructorId,attempt])
 useEffect(() => { let active = true; void Promise.all([settings.logoPath ? receiptAssetUrl(settings.logoPath) : Promise.resolve(branding?.logoUrl ?? null), settings.signaturePath ? receiptAssetUrl(settings.signaturePath) : Promise.resolve(null)]).then(([logo,signature]) => { if(active) { setLogoPreview(logo); setSignaturePreview(signature) } }); return () => { active = false } }, [settings.logoPath,settings.signaturePath,branding?.logoUrl])
 async function save() { setBusy(true); setError(''); setNotice(''); try { await saveDocumentSettings({...settings,displayName:settings.displayName.trim()||branding?.businessName||''}); setNotice('Receipt settings saved.') } catch (e) { setError(formatAppError(e)) } finally { setBusy(false) } }
 async function asset(kind: 'logo'|'signature', file?: File) { if(!file||!user||busy)return; setBusy(true); setError(''); try { const path=await uploadReceiptAsset(user.id,kind,file); setSettings(s=>({...s,[kind==='logo'?'logoPath':'signaturePath']:path})); setNotice(`${kind==='logo'?'Logo':'Signature'} uploaded. Save settings to apply it.`) } catch(e){setError(formatAppError(e))} finally{setBusy(false)} }
 async function clearAsset(kind:'logo'|'signature') { const key=kind==='logo'?'logoPath':'signaturePath', path=settings[key]; setBusy(true); try {await removeReceiptAsset(path);setSettings(s=>({...s,[key]:''}));setNotice(`${kind==='logo'?'Logo':'Signature'} removed.`)}catch(e){setError(formatAppError(e))}finally{setBusy(false)} }
 async function logo(file?: File) { if (!file || !user || busy) return; setBusy(true); setError(''); try { setBranding(await uploadInstructorLogo(user.id,file)); await refreshBranding(); setNotice('Shared business logo updated.') } catch (e) { setError(formatAppError(e)) } finally { setBusy(false) } }
 const textFields: [keyof DocumentSettings,string,number][] = [['displayName','Business / display name (blank uses branding)',120],['invoiceTitle','Invoice title',100],['receiptTitle','Receipt / payment record title',100],['amountLabel','Amount label',60],['dueLabel','Due date label',60],['studentLabel','Student label',60]]
 async function sampleDocument(index: number, action: 'download' | 'print') { if (!branding || busy) return; setBusy(true); setError(''); try { const { plan, obligation } = samplePayments[index]; await (action === 'print' ? printPaymentPdf : downloadPaymentPdf)(sampleWorkspace, { ...plan, obligations: [obligation] }, settings, branding, obligation); setNotice('Sample payment document generated. No payment data was saved.') } catch (e) { setError(formatAppError(e)) } finally { setBusy(false) } }
 const previewPlan: BillingPlan = { ...samplePayments[0].plan, effective_amount: 60, obligations: [{ ...samplePayments[0].obligation, amount: 45 }, { ...samplePayments[1].obligation, id: 'sample-record-03', name: 'Second installment', amount: 15, due_date: '2026-12-10' }] }
 const previewModel = branding ? buildPaymentDocumentModel(sampleWorkspace, previewPlan, settings, branding, previewKind === 'receipt' ? previewPlan.obligations[0] : undefined) : null
 const checks: [keyof DocumentSettings,string][] = [['showLogo','Business logo'],['showStudent','Student name'],['showCourse','Course and Session'],['showDue','Due dates'],['showReference','Deep Goal and provider references'],['showBasePrice','Course base price at issue'],['showSignature','Signature'],['showTaxId','Tax ID'],['showFooter','Footer note']]
 function selectTab(tab: EditorTab) { const params = new URLSearchParams(search); if (tab === 'identity') params.delete('tab'); else params.set('tab', tab); navigate(`${pathname}${params.size ? `?${params}` : ''}`) }
 return <PaymentShell title="Invoice, receipt & PDF settings" backPath={INSTRUCTOR_PAYMENT_SETTINGS_PATH} wideContent>
 {error && <AlertMessage>{error}</AlertMessage>}
 {loading ? <SkeletonRows count={3} label="Loading document settings…" /> : !branding ? <Button onClick={() => { setLoading(true); setError(''); setAttempt(n=>n+1) }}>Retry loading settings</Button> : <form onSubmit={e => { e.preventDefault(); void save() }}>
  <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5">
   <div className="min-w-0"><p className="text-sm font-semibold text-slate-900">Receipt and invoice designer</p><p className="mt-1 text-sm text-slate-600">Changes update the sample preview before you save.</p></div>
   <div className="grid w-full gap-2 sm:flex sm:w-auto"><Button type="button" variant="secondary" disabled={busy} onClick={()=>setSettings({...defaultDocumentSettings,displayName:branding.businessName})}>Reset to default</Button><Button disabled={busy} type="submit">{busy ? 'Saving…' : 'Save receipt settings'}</Button></div>
  </div>
  <div className="grid items-start gap-5 lg:grid-cols-12">
   <div className="flex min-w-0 flex-col gap-4 lg:col-span-7">
    <div role="tablist" aria-label="Receipt editor sections" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:grid-cols-4">
     {editorTabs.map(tab => <button key={tab.id} type="button" role="tab" id={`receipt-tab-${tab.id}`} aria-selected={activeTab===tab.id} aria-controls={`receipt-panel-${tab.id}`} onClick={()=>selectTab(tab.id)} className={`min-h-11 rounded-lg px-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${activeTab===tab.id?'bg-white text-slate-900 shadow-sm':'text-slate-600 hover:text-slate-900'}`}>{tab.label}</button>)}
    </div>

    <section role="tabpanel" id={`receipt-panel-${activeTab}`} aria-labelledby={`receipt-tab-${activeTab}`} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5">
     {activeTab==='identity' && <>
      <h2 className="font-bold text-slate-900">Document identity and labels</h2><p className="mt-1 text-sm text-slate-600">Existing payment invoices and records keep their saved values. Blank business name uses your instructor branding.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{textFields.map(([key,label,max]) => <Input key={key} label={label} maxLength={max} value={String(settings[key])} required={key !== 'displayName'} onChange={e=>setSettings(s=>({...s,[key]:e.target.value}))} />)}</div>
      <div className="mt-5 grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-3">
       <Input label="Receipt prefix" value={settings.receiptPrefix} maxLength={20} onChange={e=>setSettings(s=>({...s,receiptPrefix:e.target.value}))} />
       <Input label="Next receipt number" type="number" min={1} value={String(settings.nextReceiptNumber)} onChange={e=>setSettings(s=>({...s,nextReceiptNumber:Number(e.target.value)}))} />
       <Input label="Default currency" value={settings.currency} maxLength={3} onChange={e=>setSettings(s=>({...s,currency:e.target.value.toUpperCase()}))} />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
       <label className="flex flex-col gap-1.5 text-sm font-semibold">Page size<select value={settings.pageSize} onChange={e=>setSettings(s=>({...s,pageSize:e.target.value as 'letter'|'a4'}))} className="min-h-11 rounded-lg border border-slate-300 bg-white px-3"><option value="letter">Letter</option><option value="a4">A4</option></select></label>
       <label className="flex flex-col gap-1.5 text-sm font-semibold">Date format<select value={settings.dateFormat} onChange={e=>setSettings(s=>({...s,dateFormat:e.target.value}))} className="min-h-11 rounded-lg border border-slate-300 bg-white px-3"><option value="medium">Medium (Dec 3, 2026)</option><option value="short">Short (12/03/2026)</option><option value="long">Long (December 3, 2026)</option></select></label>
       <Input label="Locale" value={settings.locale} maxLength={40} onChange={e=>setSettings(s=>({...s,locale:e.target.value}))} />
       <label className="flex flex-col gap-1.5 text-sm font-semibold">Thank-you note<textarea rows={2} maxLength={500} value={settings.contact} onChange={e=>setSettings(s=>({...s,contact:e.target.value}))} className="rounded-lg border border-slate-300 p-3" /></label>
       <label className="flex flex-col gap-1.5 text-sm font-semibold sm:col-span-2">Footer / return policy<textarea rows={3} maxLength={1000} value={settings.footer} onChange={e=>setSettings(s=>({...s,footer:e.target.value}))} className="rounded-lg border border-slate-300 p-3" /></label>
      </div>
     </>}

     {activeTab==='business' && <>
      <h2 className="font-bold text-slate-900">Business profile and tax details</h2><p className="mt-1 text-sm text-slate-600">Legal identity and contact details printed on exported documents.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{([['legalName','Legal name'],['addressLine1','Address line 1'],['addressLine2','Address line 2'],['city','City'],['region','State / region'],['postalCode','Postal code'],['country','Country'],['phone','Phone'],['email','Email'],['website','Website'],['taxIdLabel','Tax ID label'],['taxId','Tax ID / RFC / VAT']] as const).map(([key,label])=><Input key={key} label={label} maxLength={160} value={String(settings[key])} onChange={e=>setSettings(s=>({...s,[key]:e.target.value}))} />)}</div>
     </>}

     {activeTab==='branding' && <>
      <h2 className="font-bold text-slate-900">Branding and signature</h2><p className="mt-1 text-sm text-slate-600">Add your instructor logo and tune the document header. The receipt logo can override the shared instructor logo.</p>
      <label className="mt-4 flex flex-col gap-2 rounded-xl bg-sky-50 p-4 text-sm font-semibold">Instructor logo
       {branding.logoUrl ? <img src={branding.logoUrl} alt="Current instructor logo" className="h-20 w-40 rounded-lg bg-white p-2 object-contain" /> : <span className="flex h-20 w-40 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-xs font-medium text-slate-500">No instructor logo</span>}
       <input ref={logoInput} type="file" disabled={busy} accept="image/png,image/jpeg,image/webp" onChange={e=>{ void logo(e.target.files?.[0]); e.target.value='' }} className="block max-w-full text-sm font-normal" />
       <span className="text-xs font-normal text-slate-600">PNG, JPG or WebP, up to 2 MB. This private logo is shared with your instructor branding.</span>
      </label>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
       <label className="flex flex-col gap-2 rounded-xl bg-sky-50 p-4 text-sm font-semibold">Receipt logo override
        {logoPreview ? <img src={logoPreview} alt="Current receipt logo" className="h-20 w-40 rounded-lg bg-white p-2 object-contain" /> : <span className="flex h-20 w-40 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-xs font-medium text-slate-500">Uses instructor logo</span>}
        <input type="file" disabled={busy} accept="image/png,image/jpeg,image/svg+xml" onChange={e=>{void asset('logo',e.target.files?.[0]);e.target.value=''}} className="block max-w-full text-sm font-normal" />
        <span className="text-xs font-normal text-slate-600">PNG, JPG or SVG, up to 2 MB. Save settings to apply changes.</span>
        <Button type="button" variant="secondary" disabled={busy||!settings.logoPath} onClick={()=>void clearAsset('logo')}>Remove receipt logo override</Button>
       </label>
       <div className="flex flex-col gap-4 rounded-xl bg-sky-50 p-4">
        <label className="flex flex-col gap-1.5 text-sm font-semibold">Accent color<input type="color" value={settings.accentColor} onChange={e=>setSettings(s=>({...s,accentColor:e.target.value}))} className="h-11 w-full rounded-lg border border-slate-300 bg-white p-1" /></label>
        <Input label="Printed signer name" value={settings.signerName} maxLength={120} onChange={e=>setSettings(s=>({...s,signerName:e.target.value}))} />
        <Input label="Signer title" value={settings.signerTitle} maxLength={120} onChange={e=>setSettings(s=>({...s,signerTitle:e.target.value}))} />
       </div>
      </div>
      <div className="mt-4 grid gap-3 rounded-xl bg-sky-50 p-4">
       <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">Receipt signature</p><Button type="button" variant="ghost" disabled={busy||!settings.signaturePath} onClick={()=>void clearAsset('signature')}>Remove saved signature</Button></div>
       <div className="flex flex-wrap items-center gap-3 rounded-lg bg-white p-3">
        {signaturePreview ? <img src={signaturePreview} alt="Saved receipt signature" className="max-h-16 max-w-48 object-contain" /> : <p className="text-sm text-slate-600">No signature image saved.</p>}
        <input ref={signatureInput} type="file" accept="image/png" disabled={busy} aria-label="Upload receipt signature image" className="sr-only" onChange={e=>{void asset('signature',e.target.files?.[0]);e.target.value=''}} />
        <Button type="button" variant="secondary" disabled={busy} onClick={()=>signatureInput.current?.click()}>{busy ? 'Uploading…' : 'Upload signature image'}</Button>
        <span className="text-xs text-slate-600">PNG up to 2 MB. Save receipt settings to keep it on future documents.</span>
       </div>
       <p className="text-xs text-slate-600">Or draw a signature below. The latest uploaded or drawn signature is used.</p>
       <SignatureCanvas label="Draw a receipt signature" hint="Draw business signature" signerName={settings.signerName} onChange={value=>{if(value&&user){const raw=atob(value.split(',')[1]), bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));void asset('signature',new File([bytes],'signature.png',{type:'image/png'}))}}}/>
      </div>
     </>}

     {activeTab==='fields' && <>
      <h2 className="font-bold text-slate-900">Visible document fields</h2><p className="mt-1 text-sm text-slate-600">Choose which optional details appear in the receipt and invoice PDFs.</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">{checks.map(([key,label])=><label key={key} className="flex min-h-11 items-center gap-3 rounded-lg bg-sky-50 px-3 text-sm"><input type="checkbox" checked={Boolean(settings[key])} onChange={e=>setSettings(s=>({...s,[key]:e.target.checked}))} />{label}</label>)}</div>
      <p className="mt-3 text-xs text-slate-500">Amounts and recorded/provider status labels always remain visible. Calendar and roster layouts are separate.</p>
     </>}
    </section>

    <section aria-label="Try sample payment receipts" className="rounded-2xl bg-sky-50 p-4 sm:p-5">
     <h2 className="font-semibold text-slate-900">Try sample payment receipts</h2><p className="mt-1 text-sm text-slate-600">Synthetic records for previewing PDF exports. They are never saved as student payments.</p>
     <div className="mt-3 divide-y divide-slate-200">{samplePayments.map(({ plan, obligation }, index) => <div key={obligation.id} className="flex flex-col gap-3 py-3 first:pt-0 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold">{obligation.name}</p><p className="text-sm text-slate-600">Alex Sample (Demo) · {plan.session_date} · $45.00 USD</p></div><div className="flex flex-wrap gap-2"><Button type="button" variant="secondary" disabled={busy} onClick={()=>void sampleDocument(index,'download')}><MaterialIcon name="download" size={18}/>Download PDF</Button><Button type="button" variant="secondary" disabled={busy} onClick={()=>void sampleDocument(index,'print')}><MaterialIcon name="print" size={18}/>Print</Button></div></div>)}</div>
     <p className="mt-2 text-xs text-slate-600">Uses current editor values, including unsaved changes. It does not change receipt numbering or real payments.</p>
    </section>
   </div>

   <aside className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-20 lg:col-span-5">
    <section className="rounded-2xl bg-sky-50 p-4 sm:p-5">
     <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold text-slate-900">Live document preview</h2>
      <div role="group" aria-label="Preview document type" className="inline-flex rounded-xl bg-white p-1">
       <Button type="button" variant={previewKind==='invoice'?'primary':'ghost'} className="min-h-11 rounded-lg px-3 text-xs" onClick={()=>setPreviewKind('invoice')}>Invoice</Button>
       <Button type="button" variant={previewKind==='receipt'?'primary':'ghost'} className="min-h-11 rounded-lg px-3 text-xs" onClick={()=>setPreviewKind('receipt')}>Payment record</Button>
      </div>
     </div>
     <p className="mt-1 text-sm text-slate-600">Updates as you edit. This uses the same document model as PDF export.</p>
     {previewModel && <div className="mt-4"><PaymentDocumentPreview model={previewModel} logoUrl={logoPreview} signatureUrl={signaturePreview} /></div>}
    </section>
   </aside>
  </div>
  {notice && <p role="status" className="mt-4 text-sm text-sky-800">{notice}</p>}
 </form>}
 </PaymentShell>
}
