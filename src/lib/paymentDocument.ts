import { effectiveCurrency, effectivePrice, providerStatus, type BillingPlan, type BillingWorkspace, type DocumentSettings, type Obligation } from './billing'
import { capitalizeLabel, type InstructorBranding } from '../types/branding'

export type PaymentDocumentModel = {
  title: string
  businessName: string
  documentNumberLabel: string
  documentNumber: string
  invoiceNumber: string
  studentLabel: string
  studentName: string
  courseName: string
  sessionDate: string
  basePrice: string
  address: string[]
  contacts: string[]
  taxId: string
  amountLabel: string
  amount: number
  currency: string
  dateLabel: string
  date: string
  note: string
  status: string
  reference: string
  rows: { description: string; detail: string; quantity: string; price: string; amount: string }[]
  subtotal: number
  signer: string
  signaturePath: string
  footer: string
  showLogo: boolean
  showTaxId: boolean
  showSignature: boolean
  showFooter: boolean
  accentColor: string
  accentTextColor: string
  locale: string
}

/** Who a document is from. Blank receipt settings fall back to the business branding. */
export function documentBusiness(settings: DocumentSettings, branding: InstructorBranding) {
  return {
    businessName: settings.displayName.trim() || branding.businessName,
    address: [settings.legalName, settings.addressLine1, settings.addressLine2, [settings.city, settings.region, settings.postalCode].filter(Boolean).join(' '), settings.country].filter(Boolean),
    contacts: [settings.phone, settings.email, settings.website].filter(Boolean),
    taxId: settings.showTaxId && settings.taxId ? `${settings.taxIdLabel || 'Tax ID'}: ${settings.taxId}` : '',
  }
}

/** An invoice has no record of its own, so its status comes from every line on it. */
/** Started means some of it is already paid, so the total is no longer the amount due. */
function invoiceStatus(obligations: Obligation[]): { status: string; started: boolean } {
  const lines = obligations.map(item => {
    const provider = providerStatus(item)
    return provider === 'unconfirmed' ? item.records.at(-1)?.status ?? 'unconfirmed' : provider
  })
  const all = (...states: string[]) => lines.length > 0 && lines.every(line => states.includes(line))
  if (all('confirmed')) return { status: 'Provider-confirmed', started: true }
  if (all('confirmed', 'recorded')) return { status: 'Recorded in Deep Goal', started: true }
  if (all('refunded')) return { status: 'Provider-refunded', started: false }
  if (lines.some(line => line === 'confirmed' || line === 'recorded')) return { status: 'Partly recorded', started: true }
  return { status: all('awaiting_provider') ? 'Awaiting provider confirmation' : 'Scheduled / expected', started: false }
}

export function buildPaymentDocumentModel(workspace: BillingWorkspace, plan: BillingPlan, settings: DocumentSettings, branding: InstructorBranding, record?: Obligation): PaymentDocumentModel {
  const title = record ? settings.receiptTitle : settings.invoiceTitle
  const obligations = record ? [record] : plan.obligations
  // What was billed, including fees added after the plan was saved.
  const amount = obligations.length ? obligations.reduce((sum, item) => sum + Math.round(Number(item.amount) * 100), 0) / 100
    // A plan that only held a fee has no stages. Once the fee is corrected, nothing is owed.
    : plan.stages.length ? Number(plan.effective_amount ?? effectivePrice(workspace) ?? 0) : 0
  const currency = obligations[0]?.currency ?? plan.currency ?? effectiveCurrency(workspace)
  const payment = record?.records.at(-1)
  const event = record?.events.find((item) => item.verified_at && item.status === 'confirmed')
  const date = payment?.created_at || event?.verified_at || (record ? '' : plan.session_date)
  const isInvoice = !record
  const invoice = invoiceStatus(plan.obligations)
  const amountLabel = isInvoice ? invoice.started ? 'Invoice total' : settings.amountLabel : event ? 'Amount confirmed' : payment?.status === 'recorded' ? 'Amount recorded' : 'Amount awaiting provider'
  const formatDate = (value: string) => {
    if (!value) return ''
    const d = new Date(value.includes('T') ? value : `${value}T12:00:00`)
    if (Number.isNaN(d.valueOf())) return value
    return new Intl.DateTimeFormat(settings.locale || undefined, { dateStyle: settings.dateFormat === 'short' || settings.dateFormat === 'long' ? settings.dateFormat : 'medium' }).format(d)
  }
  const money = (value: number, code = currency || settings.currency) => {
    try { return new Intl.NumberFormat(settings.locale || undefined, { style: 'currency', currency: code }).format(value) }
    catch { return `${value.toFixed(2)} ${code}` }
  }
  const rows = obligations.length ? obligations.map((item) => ({
    description: item.name,
    detail: settings.showDue && item.due_date ? `${settings.dueLabel}: ${formatDate(item.due_date)}` : '',
    quantity: '1',
    price: money(Number(item.amount)),
    amount: money(Number(item.amount)),
  })) : !plan.stages.length ? [] : [{ description: settings.showCourse ? `${workspace.courseName} · Session ${formatDate(plan.session_date)}` : settings.invoiceTitle, detail: '', quantity: '1', price: money(amount), amount: money(amount) }]
  return {
    title,
    ...documentBusiness(settings, branding),
    documentNumberLabel: record ? 'Receipt #' : 'Plan #',
    // Each record keeps its own number, even when it is recorded again.
    documentNumber: record ? `${settings.receiptPrefix}${record.id.slice(0, 8).toUpperCase()}` : plan.id.slice(0, 8).toUpperCase(),
    invoiceNumber: settings.showReference ? `Plan ${plan.id.slice(0, 8).toUpperCase()}` : '',
    studentLabel: settings.studentLabel.trim() || capitalizeLabel(branding.studentTermSingular),
    studentName: settings.showStudent ? workspace.studentName : '',
    courseName: settings.showCourse ? workspace.courseName : '',
    sessionDate: formatDate(plan.session_date),
    basePrice: settings.showBasePrice && plan.base_price != null ? `Course price when billed: ${money(Number(plan.base_price), plan.base_currency || currency)}` : '',
    amountLabel,
    amount,
    currency,
    dateLabel: event ? 'Provider confirmed' : payment?.status === 'recorded' ? 'Date recorded' : isInvoice ? 'Session date' : 'Record date',
    date: formatDate(date || (record?.due_date ?? '')),
    note: payment?.note || settings.contact,
    status: isInvoice ? invoice.status : event ? 'Provider-confirmed' : payment?.status === 'recorded' ? 'Recorded in Deep Goal' : payment?.status === 'awaiting_provider' ? 'Awaiting provider confirmation' : 'Scheduled / expected',
    reference: settings.showReference && event?.reference ? `${event.provider} reference · ${event.reference}` : '',
    rows,
    subtotal: amount,
    signer: [settings.signerName, settings.signerTitle].filter(Boolean).join(' · '),
    signaturePath: settings.signaturePath,
    footer: settings.footer,
    showLogo: settings.showLogo,
    showTaxId: settings.showTaxId,
    showSignature: settings.showSignature,
    showFooter: settings.showFooter,
    accentColor: paymentDocumentAccent(settings.accentColor),
    accentTextColor: paymentDocumentAccentText(settings.accentColor),
    locale: settings.locale,
  }
}

export function paymentDocumentAccent(color: string): string {
  return /^#[0-9a-f]{6}$/i.test(color) ? color : '#0284C7'
}

export function paymentDocumentAccentText(color: string): string {
  const hex = paymentDocumentAccent(color).slice(1)
  const channels = [Number.parseInt(hex.slice(0,2),16),Number.parseInt(hex.slice(2,4),16),Number.parseInt(hex.slice(4,6),16)]
  const luminance = channels.map(v => { const c=v/255; return c<=.04045?c/12.92:((c+.055)/1.055)**2.4 }).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0)
  return luminance > .18 ? '#0f172a' : '#ffffff'
}
