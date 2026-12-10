import { effectiveCurrency, effectivePrice, money, providerLabel, recordedLabel, type BillingPlan, type BillingWorkspace, type DocumentSettings, type Obligation } from '../lib/billing'
import type { InstructorBranding } from '../types/branding'
import { downloadPdfFile, printPdfFile } from './pdfFiles'
import { receiptAssetUrl } from '../lib/api/billing'

export async function renderReceipt(w: BillingWorkspace, plan: BillingPlan, settings: DocumentSettings, branding: InstructorBranding, receipt?: Obligation) {
 const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
 const doc = new jsPDF({ unit: 'pt', format: settings.pageSize === 'a4' ? 'a4' : 'letter' }), margin = 42, width = doc.internal.pageSize.getWidth() - 84
 const clean = (s: string) => s.replace(/\u00a0/g, ' ')
 const fmtMoney = (minor: number, currency: string) => { try { return new Intl.NumberFormat(settings.locale || undefined, { style: 'currency', currency: currency || settings.currency }).format(minor / 100) } catch { return `${(minor / 100).toFixed(2)} ${currency}` } }
 const fmtDate = (value: string) => { const date = new Date(`${value}T12:00:00`); return Number.isNaN(date.valueOf()) ? value : new Intl.DateTimeFormat(settings.locale || undefined, { dateStyle: settings.dateFormat === 'short' ? 'short' : 'medium' }).format(date) }
 const business = settings.displayName.trim() || branding.businessName
 doc.setProperties({ title: receipt ? settings.receiptTitle : settings.invoiceTitle, creator: business, subject: `Session ${plan.session_date}` })
 doc.setTextColor(15, 23, 42); doc.setFontSize(11)
 let y = 46
 if (settings.showLogo && (settings.logoPath || branding.logoUrl)) {
 try { const url = settings.logoPath ? await receiptAssetUrl(settings.logoPath) : branding.logoUrl; if (url) { const image = await logoData(url); const dims = doc.getImageProperties(image); const scale = Math.min(140 / dims.width, 64 / dims.height); doc.addImage(image, 'PNG', margin, y, dims.width * scale, dims.height * scale, undefined, 'FAST'); y += dims.height * scale + 8 } } catch { /* Missing/expired logos use text identity. */ }
 }
 const text = (value: string, size = 11) => {
 doc.setFontSize(size)
 const lines = doc.splitTextToSize(clean(value), width) as string[]
 for (const line of lines) { if (y > 728) { doc.addPage(); y = 46 } doc.text(line, margin, y); y += size * 1.4 }
 y += 6
 }
 text(business, 15)
 if (settings.legalName) text(settings.legalName)
 text(receipt ? settings.receiptTitle : settings.invoiceTitle, 23)
 const address = [settings.addressLine1,settings.addressLine2,[settings.city,settings.region,settings.postalCode].filter(Boolean).join(' '),settings.country].filter(Boolean).join('\n')
 if (address) text(address)
 const contacts = [settings.phone,settings.email,settings.website].filter(Boolean).join(' · ')
 if (contacts || settings.contact) text([contacts,settings.contact].filter(Boolean).join(' · '))
 if (settings.showTaxId && settings.taxId) text(`${settings.taxIdLabel || 'Tax ID'}: ${settings.taxId}`)
 if (settings.showStudent) text(`${settings.studentLabel}: ${w.studentName}`)
 if (settings.showCourse) text(`Course: ${w.courseName} | Session: ${fmtDate(plan.session_date)}`)
 text(`Invoice revision ${plan.revision} | Dates in ${w.timezone}`, 9)
 if (settings.showBasePrice) text(`Course base at issue: ${money(plan.base_price, plan.base_currency)} / Session`)
 text(`Student effective amount at issue: ${money(plan.effective_amount ?? effectivePrice(w), plan.currency ?? effectiveCurrency(w))}`)
 const obligations = receipt ? [receipt] : plan.obligations
 autoTable(doc, {
 startY: y, margin: { left: margin, right: margin, top: 42, bottom: 48 },
 head: [['Stage', settings.amountLabel, ...(settings.showDue ? [settings.dueLabel] : []), 'Deep Goal record', 'Provider status']],
 body: obligations.map(o => [o.name, fmtMoney(Math.round(Number(o.amount) * 100), o.currency), ...(settings.showDue ? [fmtDate(o.due_date)] : []), recordedLabel(o), providerLabel(o)]),
 styles: { fontSize: 10, cellPadding: 8, overflow: 'linebreak', textColor: [15,23,42] }, headStyles: { fillColor: hexRgb(settings.accentColor), textColor: [255,255,255] }, alternateRowStyles: { fillColor: [248,250,252] },
 })
 y = (doc as typeof doc & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22
 const subtotal = obligations.reduce((n,o) => n + Math.round(Number(o.amount) * 100), 0)
 text(`Subtotal: ${fmtMoney(subtotal, obligations[0]?.currency ?? effectiveCurrency(w))}`, 11)
 text(`Total: ${fmtMoney(subtotal, obligations[0]?.currency ?? effectiveCurrency(w))}`, 13)
 text('Payments take place outside Deep Goal. An instructor record or attached receipt does not verify provider settlement. Only a matching verified provider event confirms a payment.', 10)
 if (settings.showReference) {
 text(`Deep Goal invoice ID: ${plan.id}`, 9)
 for (const o of obligations) for (const event of o.events) text(`${event.provider} reference: ${event.reference} | ${event.status} | ${money(event.amount,event.currency)} | verified ${event.verified_at}`, 9)
 }
 if (receipt) text(`Receipt number: ${settings.receiptPrefix}${String(settings.nextReceiptNumber).padStart(6,'0')}`, 10)
 if (settings.showSignature && settings.signaturePath) {
  try { const url = await receiptAssetUrl(settings.signaturePath); if (url) { const image = await logoData(url); if (y > 670) { doc.addPage(); y = 46 } doc.addImage(image,'PNG',margin,y,120,42,undefined,'FAST'); y += 48 } } catch { /* Text signer fallback remains available. */ }
 }
 if (settings.showSignature && settings.signerName) text(settings.signerName + (settings.signerTitle ? ` · ${settings.signerTitle}` : ''), 10)
 if (settings.showFooter && settings.footer) text(settings.footer, 10)
 for (let page=1; page<=doc.getNumberOfPages(); page++) { doc.setPage(page); doc.setFontSize(8); doc.setTextColor(100,116,139); doc.text(`${receipt ? 'Payment record' : 'Invoice'} | ${page} / ${doc.getNumberOfPages()}`, margin, 766) }
 return new Uint8Array(doc.output('arraybuffer'))
}
// Retain the existing invoice/payment-record API for current callers.
export async function buildPaymentPdf(w: BillingWorkspace, plan: BillingPlan, settings: DocumentSettings, branding: InstructorBranding, receipt?: Obligation) {
 return renderReceipt(w,plan,settings,branding,receipt)
}
export async function downloadPaymentPdf(w: BillingWorkspace, plan: BillingPlan, settings: DocumentSettings, branding: InstructorBranding, receipt?: Obligation) {
 const bytes = await buildPaymentPdf(w,plan,settings,branding,receipt)
 downloadPdfFile(bytes, `${receipt ? 'Payment-record' : 'Invoice'}-${plan.session_date}-${(receipt?.id ?? plan.id).slice(0,8)}.pdf`)
}
export async function printPaymentPdf(w: BillingWorkspace, plan: BillingPlan, settings: DocumentSettings, branding: InstructorBranding, receipt?: Obligation) {
 await printPdfFile(await buildPaymentPdf(w, plan, settings, branding, receipt))
}
async function logoData(url: string): Promise<string> {
 const img = new Image(); img.crossOrigin = 'anonymous'; img.src = url; await img.decode()
 const scale = Math.min(600 / img.naturalWidth, 600 / img.naturalHeight, 1)
 const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(img.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
 const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Image unavailable')
 ctx.drawImage(img,0,0,canvas.width,canvas.height)
 return canvas.toDataURL('image/png')
}
function hexRgb(color: string): [number,number,number] { const match = /^#([0-9a-f]{6})$/i.exec(color); if (!match) return [15,118,110]; const n = Number.parseInt(match[1],16); return [n>>16,(n>>8)&255,n&255] }
