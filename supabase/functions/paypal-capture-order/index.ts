import { checkout, receipt, settle, json } from '../_shared/paypal.ts'

checkout(true, async (api, payment) => {
  const path = '/v2/checkout/orders/' + payment.paypal_order_id
  if (payment.paypal_seller_id) {
    const before = await api(path)
    const unit = before.purchase_units?.[0]
    if (unit?.payee?.merchant_id!==payment.paypal_seller_id || unit.reference_id!==payment.id ||
      unit.custom_id!==payment.booking_request_id || unit.amount?.currency_code!=='USD' ||
      Number(unit.amount.value)!==Number(payment.gross_amount)) throw new Error('Order mismatch')
  }
  let order
  try {
    order = await api(path+'/capture',{},'cap-'+payment.id.replaceAll('-',''))
  } catch (error) {
    if (error instanceof Error && error.message === 'INSTRUMENT_DECLINED') return json({retry:true})
    // A lost response or simultaneous webhook may mean PayPal already captured.
    order = await api(path)
  }
  if (!order.purchase_units?.[0]?.custom_id) order=await api(path)
  const unit = order.purchase_units?.[0]
  const capture = unit?.payments?.captures?.[0]
  if (order.id !== payment.paypal_order_id || unit?.reference_id !== payment.id ||
      unit.custom_id !== payment.booking_request_id || !capture?.id) throw new Error('Capture unavailable')
  return receipt(await settle(order.id,capture,order.payer))
})
