import { checkout, db, json } from '../_shared/paypal.ts'

checkout(false, async (api, payment) => {
  if (payment.paypal_order_id) return json({orderId:payment.paypal_order_id})
  const order = await api('/v2/checkout/orders', {
    intent:'CAPTURE',
    purchase_units:[{
      ...(payment.paypal_seller_id ? {payee:{merchant_id:payment.paypal_seller_id}} : {}),
      reference_id:payment.id, custom_id:payment.booking_request_id,
      description:Array.from(payment.snapshot.course + ' · ' + payment.snapshot.swimmer).slice(0,127).join(''),
      amount:{currency_code:'USD',value:Number(payment.gross_amount).toFixed(2)},
    }],
  },payment.id)
  if (!order.id) throw new Error('Missing order')
  const {error} = await db.from('payments').update({paypal_order_id:order.id})
    .eq('id',payment.id).eq('status','pending').is('paypal_order_id',null).select('id').single()
  if (error) {
    const {data} = await db.from('payments').select('paypal_order_id').eq('id',payment.id).eq('status','pending').single()
    if (data?.paypal_order_id !== order.id) throw new Error('Order changed')
  }
  return json({orderId:order.id})
})
