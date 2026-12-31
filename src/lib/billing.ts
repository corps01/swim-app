import { formatCalendarDateKey } from './timeZone/calendar'
export type BillingCurrency = 'USD' | 'EUR' | 'GBP'
export type PaymentStage = { name: string; kind: 'percent' | 'fixed'; value: number; dueRule: 'enrollment' | 'first_session' | 'selected_session'; daysBefore: number }
export type StagePreview = { position: number; name: string; amount: number; currency: string; due_date: string }
export type PaymentRecord = { id: string; status: 'recorded' | 'awaiting_provider'; note: string; actor_id: string; created_at: string }
export type ProviderEvent = { id: string; provider: string; reference: string; status: 'confirmed' | 'declined' | 'refunded'; amount: number; currency: string; verified_at: string; created_at: string }
export type Receipt = { id: string; name: string; path: string; created_at: string }
export type Obligation = StagePreview & { id: string; revision: number; records: PaymentRecord[]; events: ProviderEvent[]; receipts: Receipt[] }
export type BillingPlan = { base_price: number | null; base_currency: string; effective_amount: number; currency: string; id: string; session_date: string; stages: PaymentStage[]; revision: number; obligations: Obligation[] }
export type BillingWorkspace = {
 enrollmentStatus: 'active' | 'pending' | 'inactive'; id: string; childId: string; studentName: string; courseId: string; courseName: string; instructorId: string; timezone: string; enrolledAt: string;
 basePrice: number | null; baseCurrency: string;
 pricing: { amount: number | null; currency: BillingCurrency; note: string; revision: number; updated_at: string } | null;
 plans: BillingPlan[]; history: { id: string; action: string; actor_id: string; created_at: string; before_value: unknown; after_value: unknown }[];
}
export const defaultStages: PaymentStage[] = [
 { name: 'Beginning', kind: 'percent', value: 50, dueRule: 'enrollment', daysBefore: 0 },
 { name: 'Before Session', kind: 'percent', value: 50, dueRule: 'selected_session', daysBefore: 7 },
]
export function effectivePrice(w: BillingWorkspace) { return w.pricing?.amount ?? w.basePrice }
export function effectiveCurrency(w: BillingWorkspace) { return w.pricing?.amount != null ? w.pricing.currency : w.baseCurrency }
export function money(amount: number | null, currency: string) {
 if (amount == null) return 'Not set'
 try { return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount) }
 catch { return `${amount.toFixed(2)} ${currency}` }
}
/** An online booking is paid once, however many Sessions the weekly time has. */
export function bookingPriceLabel(price: number | null | undefined, currency: string) {
 return price == null ? 'Ask for the price' : Number(price) === 0 ? 'Free' : `${money(Number(price), currency)} once for the weekly time`
}
// Only matching, verified, full-stage events are eligible to describe confirmation.
export function providerStatus(o: Obligation) {
 const event = [...o.events].reverse().find(e => e.verified_at && Number(e.amount) === Number(o.amount) && e.currency === o.currency)
 return event?.status ?? 'unconfirmed'
}
export function providerLabel(o: Obligation) {
 const status = providerStatus(o)
 return status === 'confirmed' ? 'Provider-confirmed' : status === 'declined' ? 'Provider-declined' : status === 'refunded' ? 'Provider-refunded' : 'No provider confirmation'
}
export function recordedLabel(o: Obligation) {
 const r = o.records.at(-1)
 return r?.status === 'recorded' ? 'Recorded in Deep Goal' : r?.status === 'awaiting_provider' ? 'Awaiting provider confirmation' : 'Scheduled / expected'
}
/** Nothing on this plan is left for the family to pay. */
export const allRecorded = (obligations: Obligation[]) => obligations.every(o => providerStatus(o) === 'confirmed' || o.records.at(-1)?.status === 'recorded')
/** One plain status for families, with no split between instructor and provider records. */
export function familyPaymentStatus(o: Obligation, timezone: string): { tone: 'positive' | 'attention' | 'neutral'; label: string } {
 const provider = providerStatus(o), record = o.records.at(-1)?.status
 if (provider === 'confirmed') return { tone: 'positive', label: 'Paid' }
 if (provider === 'refunded') return { tone: 'neutral', label: 'Refunded' }
 if (record === 'recorded') return { tone: 'positive', label: 'Recorded as paid' }
 if (record === 'awaiting_provider') return { tone: 'neutral', label: 'Payment being confirmed' }
 return o.due_date <= formatCalendarDateKey(new Date(), timezone) ? { tone: 'attention', label: 'Due' } : { tone: 'neutral', label: 'Not recorded as paid' }
}
/** Notes the app writes when a booking or request closes. Anything else came from the instructor. */
const closedNotes: Record<string, 'Withdrawn' | 'Ended' | 'Not approved'> = {
 'Withdrawn by the family.': 'Withdrawn', 'You left this course.': 'Ended', 'This enrollment ended.': 'Ended', 'This course was cancelled.': 'Ended',
 'Another course in this request was cancelled.': 'Ended', 'The original Session was cancelled.': 'Ended', 'This place was filled.': 'Not approved',
 'Automatically closed because another time was accepted for this student and course.': 'Not approved',
}
export function closedBooking(note?: string | null): { label: 'Withdrawn' | 'Ended' | 'Not approved'; text: string } {
 const text = note?.trim() ?? '', label = closedNotes[text]
 if (label === 'Withdrawn') return { label, text: 'You withdrew this request.' }
 if (label) return { label, text: text.startsWith('Automatically closed because') ? 'Another time in this course was accepted instead.' : text }
 return { label: 'Not approved', text: text ? `Instructor’s note: ${text}` : 'Your instructor couldn’t offer this time. You can request another one.' }
}
/** The same notes for the instructor. Null means the note is their own reply. */
export function closedForInstructor(note?: string | null): { label: string; text: string } | null {
 const text = note?.trim() ?? '', label = closedNotes[text]
 if (!label) return null
 if (label === 'Withdrawn') return { label: 'Withdrawn by the family', text: '' }
 return { label: label === 'Ended' ? label : 'Declined', text: text === 'You left this course.' ? 'The family left this course.' : closedBooking(text).text }
}
/** A label the app fills in. The database needs a word, so the default is stored as Student and shown as the instructor's own term. */
export const defaultStudentLabel = 'Student'
export type DocumentSettings = {
 displayName: string; invoiceTitle: string; receiptTitle: string; amountLabel: string; dueLabel: string; studentLabel: string; contact: string; footer: string;
 showLogo: boolean; showStudent: boolean; showCourse: boolean; showDue: boolean; showReference: boolean; showBasePrice: boolean;
 legalName: string; addressLine1: string; addressLine2: string; city: string; region: string; postalCode: string; country: string;
 phone: string; email: string; website: string; taxId: string; taxIdLabel: string; signerName: string; signerTitle: string;
 logoPath: string; signaturePath: string; accentColor: string; currency: string; locale: string; dateFormat: string; pageSize: 'letter' | 'a4';
 showSignature: boolean; showTaxId: boolean; showFooter: boolean; receiptPrefix: string; nextReceiptNumber: number;
}
export const defaultDocumentSettings: DocumentSettings = {
 displayName: '', invoiceTitle: 'Invoice', receiptTitle: 'Payment record', amountLabel: 'Amount due', dueLabel: 'Due date', studentLabel: '', contact: '', footer: '',
 showLogo: true, showStudent: true, showCourse: true, showDue: true, showReference: true, showBasePrice: true,
 legalName: '', addressLine1: '', addressLine2: '', city: '', region: '', postalCode: '', country: '', phone: '', email: '', website: '', taxId: '', taxIdLabel: 'Tax ID', signerName: '', signerTitle: '', logoPath: '', signaturePath: '', accentColor: '#0284C7', currency: 'USD', locale: 'en-US', dateFormat: 'medium', pageSize: 'letter', showSignature: true, showTaxId: false, showFooter: true, receiptPrefix: 'R-', nextReceiptNumber: 1,
}
export function validateStages(stages: PaymentStage[], total: number | null): string | null {
 if (total == null) return 'Set an effective price first.'
 if (!stages.length || stages.length > 12) return 'Add 1–12 payment stages.'
 const kind = stages[0].kind
 if (stages.some(s => !s.name.trim() || s.name.length > 100 || s.kind !== kind || !Number.isFinite(s.value) || s.value < 0 || Math.abs(s.value * 100 - Math.round(s.value * 100)) > 0.000001 || !Number.isInteger(s.daysBefore) || s.daysBefore < 0 || s.daysBefore > 365)) return 'Enter valid names, non-negative amounts and whole days (0–365). Use one amount type for all stages.'
 const sum = stages.reduce((n, s) => n + Math.round(s.value * 100), 0)
 return sum !== Math.round((kind === 'percent' ? 100 : total) * 100) ? (kind === 'percent' ? 'Percentages must total 100%.' : 'Fixed stages must total the effective Session price.') : null
}
