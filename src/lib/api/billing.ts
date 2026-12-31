import { validatedUpload, rasterFile } from './validatedUpload'
import { getSupabaseClient } from '../supabase'
import { formatAppError } from '../errors'
import { fetchBillingReviews, fetchSessionOutcomes, type SessionOutcome } from './schedule'
import { isUnusedCredit } from '../sessionBilling'
import { defaultDocumentSettings, defaultStudentLabel, type BillingWorkspace, type DocumentSettings, type PaymentStage, type Receipt, type StagePreview } from '../billing'

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
 const { data, error } = await getSupabaseClient().rpc(name, args)
 if (error) throw new Error(formatAppError(error))
 return data as T
}
export async function fetchBillingWorkspace(id?: string) { return rpc<BillingWorkspace[]>('get_billing_workspace', { eid: id ?? null }) }
export async function saveStudentPrice(id: string, price: number | null, currency: string, note: string, revision: number) {
 return rpc<void>('save_student_price', { eid: id, price, curr: currency, reason: note, expected_revision: revision })
}
export async function previewPaymentPlan(id: string, session: string, stages: PaymentStage[]) {
 return rpc<StagePreview[]>('billing_plan_stages', { eid: id, session_day: session, stages })
}
export async function savePaymentPlan(id: string, session: string, stages: PaymentStage[], revision: number) {
 return rpc<string>('save_billing_plan', { eid: id, session_day: session, stages, expected_revision: revision })
}
export async function recordPayment(id: string, requestId: string, status: 'recorded' | 'awaiting_provider', note: string) {
 return rpc<void>('record_payment', { oid: id, request_id: requestId, record_status: status, record_note: note })
}
/** Refunds and decisions still open, then credits nobody has used on a bill yet. */
export async function fetchOpenBilling(): Promise<SessionOutcome[]> {
 const [reviews, outcomes] = await Promise.all([fetchBillingReviews(), fetchSessionOutcomes()])
 return [...reviews, ...outcomes.filter(isUnusedCredit)]
}
export async function fetchDocumentSettings(instructorId: string): Promise<DocumentSettings> {
 const { data, error } = await getSupabaseClient().from('payment_document_settings').select('settings').eq('instructor_id', instructorId).maybeSingle()
 if (error) throw new Error(formatAppError(error))
 const saved: DocumentSettings = { ...defaultDocumentSettings, ...data?.settings }
 // Older saves stored the previous defaults, which nobody chose.
 return { ...saved, amountLabel: saved.amountLabel === 'Amount' ? defaultDocumentSettings.amountLabel : saved.amountLabel, studentLabel: saved.studentLabel === defaultStudentLabel ? '' : saved.studentLabel }
}
export async function saveDocumentSettings(settings: DocumentSettings) { return rpc<void>('save_payment_document_settings', { config: { ...settings, studentLabel: settings.studentLabel.trim() || defaultStudentLabel } }) }
export async function receiptAssetUrl(path: string) {
 const { data, error } = await getSupabaseClient().storage.from('instructor-branding').createSignedUrl(path, 60)
 if (error) return null
 return data.signedUrl
}
export async function receiptAssetBlob(path: string): Promise<Blob | null> {
 const { data, error } = await getSupabaseClient().storage.from('instructor-branding').download(path)
 if (error) return null
 return data
}
export async function uploadReceiptAsset(accountId: string, kind: 'logo' | 'signature', file: File): Promise<string> {
 if (!file.size || file.size > 2 * 1024 * 1024) throw new Error('Choose a nonempty image up to 2 MB.')
 const allowed = kind === 'logo' ? ['image/png','image/jpeg','image/svg+xml'] : ['image/png']
 if (!allowed.includes(file.type)) throw new Error(kind === 'logo' ? 'Choose a PNG, JPG or SVG logo.' : 'Choose a PNG signature image.')
 const bytes = new Uint8Array(await file.arrayBuffer())
 const png = bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71
 const jpg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
 let safeFile = file
 if (file.type === 'image/png' && !png || file.type === 'image/jpeg' && !jpg) throw new Error('Image contents do not match the selected file type.')
 if (file.type === 'image/svg+xml') {
  const svg = new TextDecoder().decode(bytes)
  if (/<script|<foreignObject|\bon\w+\s*=|(?:href|src)\s*=\s*["']\s*(?:https?:|\/\/|data:)/i.test(svg) || !/<svg[\s>]/i.test(svg)) throw new Error('This SVG contains unsupported or external content.')
  safeFile = new File([svg.replace(/<\?xml[^>]*>/gi,'').replace(/<!DOCTYPE[^>]*>/gi,'')], file.name, { type: file.type })
 }
 safeFile = await rasterFile(safeFile)
 const ext = safeFile.type === 'image/jpeg' ? 'jpg' : 'png'
 const path = `${accountId}/receipt-assets/${kind}-${crypto.randomUUID()}.${ext}`
 const { error } = await validatedUpload('instructor-branding', path, safeFile)
 if (error) throw new Error(formatAppError(error))
 return path
}
export async function removeReceiptAsset(path: string) {
 if (!path) return
 const { error } = await getSupabaseClient().storage.from('instructor-branding').remove([path])
 if (error) throw new Error(formatAppError(error))
}
export async function receiptDownloadUrl(receipt: Receipt) {
 const { data, error } = await getSupabaseClient().storage.from('payment-receipts').createSignedUrl(receipt.path, 60)
 if (error) throw new Error(formatAppError(error))
 return data.signedUrl
}
export async function fetchReceiptFile(receipt: Receipt): Promise<Blob> {
 const { data, error } = await getSupabaseClient().storage.from('payment-receipts').download(receipt.path)
 if (error) throw new Error(formatAppError(error))
 if (!data?.size) throw new Error('The receipt file is unavailable. Please retry or ask your instructor to upload it again.')
 return data
}
export async function attachReceipt(enrollmentId: string, obligationId: string, file: File) {
 if (!['application/pdf', 'image/png', 'image/jpeg'].includes(file.type) || !file.size || file.size > 10 * 1024 * 1024) throw new Error('Choose a PDF, PNG or JPG up to 10 MB.')
 const header = new Uint8Array(await file.slice(0, 8).arrayBuffer())
 const valid = file.type === 'application/pdf' ? new TextDecoder().decode(header).startsWith('%PDF-') : file.type === 'image/png' ? header[0] === 137 && header[1] === 80 && header[2] === 78 && header[3] === 71 : header[0] === 255 && header[1] === 216 && header[2] === 255
 if (!valid) throw new Error('File contents do not match its type.')
 const id = crypto.randomUUID(), ext = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : 'jpg'
 const path = `${enrollmentId}/${id}/receipt.${ext}`
 const bucket = getSupabaseClient().storage.from('payment-receipts')
 const { error } = await validatedUpload('payment-receipts', path, file)
 if (error) throw new Error(formatAppError(error))
 try { await rpc<void>('attach_payment_receipt', { oid: obligationId, rid: id, file_path: path, file_name: file.name.slice(0, 200) }) }
 catch (err) {
  // A lost metadata response may already have attached the receipt. Never delete it then.
  const { data: attached, error: readError } = await getSupabaseClient().from('payment_receipts').select('id').eq('id',id).maybeSingle()
  if (attached) return
  if (!readError) {
   const cleanup = await bucket.remove([path])
   if (cleanup.error) throw new Error(`${formatAppError(err)} The private upload could not be cleaned up; reload before retrying.`)
  }
  throw err
 }
}
