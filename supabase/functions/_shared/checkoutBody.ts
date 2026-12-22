export function validCheckoutBody(body: unknown, capture: boolean): body is {
  bookingRequestId: string, merchantId?: string | null, orderId?: string, config?: boolean
} {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false
  const fields = body as Record<string, unknown>
  const allowed = ['bookingRequestId', 'merchantId', capture ? 'orderId' : 'config']
  return Object.keys(fields).every(key => allowed.includes(key)) &&
    typeof fields.bookingRequestId === 'string' && !!fields.bookingRequestId.trim() &&
    (fields.merchantId == null || typeof fields.merchantId === 'string') &&
    (capture ? typeof fields.orderId === 'string' && /^[A-Z0-9]+$/.test(fields.orderId)
      : fields.config === undefined || typeof fields.config === 'boolean')
}
