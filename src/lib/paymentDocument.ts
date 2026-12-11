import { effectiveCurrency, effectivePrice, type BillingPlan, type BillingWorkspace, type DocumentSettings, type Obligation } from './billing'
import type { InstructorBranding } from '../types/branding'

export type PaymentDocumentModel = {
  title: string
  businessName: string
  receiptNumber: string
  documentNumberLabel: string
  documentNumber: string
  invoiceNumber: string
  studentName: string
  courseName: string
  sessionDate: string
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
  rows: { description: string; quantity: string; price: string; amount: string }[]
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

export function buildPaymentDocumentModel(workspace: BillingWorkspace, plan: BillingPlan, settings: DocumentSettings, branding: InstructorBranding, record?: Obligation): PaymentDocumentModel {
  const title = record ? settings.receiptTitle : settings.invoiceTitle
  const amount = record ? Number(record.amount) : Number(plan.effective_amount ?? effectivePrice(workspace) ?? 0)
  const currency = record?.currency ?? plan.currency ?? effectiveCurrency(workspace)
  const payment = record?.records.at(-1)
  const event = record?.events.find((item) => item.verified_at && item.status === 'confirmed')
  const date = payment?.created_at || event?.verified_at || (record ? '' : plan.session_date)
  const isInvoice = !record
  const amountLabel = isInvoice ? 'Amount due' : event ? 'Amount confirmed' : payment?.status === 'recorded' ? 'Amount recorded' : 'Amount awaiting provider'
  const number = `${settings.receiptPrefix}${String(settings.nextReceiptNumber).padStart(6, '0')}`
  const formatDate = (value: string) => {
    if (!value) return ''
    const d = new Date(value.includes('T') ? value : `${value}T12:00:00`)
    if (Number.isNaN(d.valueOf())) return value
    return new Intl.DateTimeFormat(settings.locale || undefined, { dateStyle: settings.dateFormat === 'short' ? 'short' : 'medium' }).format(d)
  }
  const money = (value: number) => {
    try { return new Intl.NumberFormat(settings.locale || undefined, { style: 'currency', currency: currency || settings.currency }).format(value) }
    catch { return `${value.toFixed(2)} ${currency}` }
  }
  const obligations = record ? [record] : plan.obligations
  const rows = obligations.length ? obligations.map((item) => ({
    description: item.name,
    quantity: '1',
    price: money(Number(item.amount)),
    amount: money(Number(item.amount)),
  })) : [{ description: settings.showCourse ? `${workspace.courseName} · Session ${formatDate(plan.session_date)}` : settings.invoiceTitle, quantity: '1', price: money(amount), amount: money(amount) }]
  return {
    title,
    businessName: settings.displayName.trim() || branding.businessName,
    receiptNumber: number,
    documentNumberLabel: record ? 'Receipt #' : 'Plan #',
    documentNumber: record ? number : plan.id.slice(0, 8).toUpperCase(),
    invoiceNumber: `Plan ${plan.id.slice(0, 8).toUpperCase()}`,
    studentName: settings.showStudent ? workspace.studentName : '',
    courseName: settings.showCourse ? workspace.courseName : '',
    sessionDate: formatDate(plan.session_date),
    address: [settings.legalName, settings.addressLine1, settings.addressLine2, [settings.city, settings.region, settings.postalCode].filter(Boolean).join(' '), settings.country].filter(Boolean),
    contacts: [settings.phone, settings.email, settings.website].filter(Boolean),
    taxId: settings.showTaxId && settings.taxId ? `${settings.taxIdLabel || 'Tax ID'}: ${settings.taxId}` : '',
    amountLabel,
    amount,
    currency,
    dateLabel: event ? 'Provider confirmed' : payment?.status === 'recorded' ? 'Date recorded' : isInvoice ? 'Session date' : 'Record date',
    date: formatDate(date || (record?.due_date ?? '')),
    note: payment?.note || settings.contact,
    status: event ? 'Provider-confirmed' : payment?.status === 'recorded' ? 'Recorded in Deep Goal' : payment?.status === 'awaiting_provider' ? 'Awaiting provider confirmation' : 'Scheduled / expected',
    reference: event?.reference ? `${event.provider} reference · ${event.reference}` : settings.showReference ? `Session plan · ${plan.id.slice(0, 8)} · revision ${plan.revision}` : '',
    rows,
    subtotal: obligations.reduce((sum, item) => sum + Number(item.amount), 0) || amount,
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
