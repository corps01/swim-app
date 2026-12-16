import { db, json, paypal, paypalSetting, secret, settle } from './paypal.ts'

export async function handlePayPalWebhook(req: Request, platform=false) {
  if (req.method !== 'POST') return json({},405)
  const fields = ['auth_algo','cert_url','transmission_id','transmission_sig','transmission_time']
  const signature = Object.fromEntries(fields.map(k=>[k,req.headers.get('paypal-'+k.replaceAll('_','-'))]))
  if (Object.values(signature).some(v=>!v)) return json({},401)
  let event
  try {
    const reader = req.body!.getReader()
    const decoder = new TextDecoder('utf-8',{fatal:true})
    let size=0, raw=''
    while (true) {
      const {done,value}=await reader.read()
      if (done) break
      size+=value.length
      if (size>262144) return json({},413)
      raw+=decoder.decode(value,{stream:true})
    }
    event=JSON.parse(raw+decoder.decode())
  } catch { return json({},400) }
  try {
    let api=await paypal(platform)
    const check=await api('/v1/notifications/verify-webhook-signature',{
      ...signature,webhook_id:platform ? secret('PAYPAL_PLATFORM_WEBHOOK_ID') : paypalSetting('WEBHOOK_ID'),webhook_event:event,
    })
    if (check.verification_status!=='SUCCESS') return json({},401)
    const kind=event.event_type==='PAYMENT.CAPTURE.DECLINED' ? 'PAYMENT.CAPTURE.DENIED' : event.event_type
    if (!['PAYMENT.CAPTURE.COMPLETED','PAYMENT.CAPTURE.DENIED','PAYMENT.CAPTURE.REFUNDED'].includes(kind)) return json({ignored:true})
    const resource=event.resource
    const refund=kind==='PAYMENT.CAPTURE.REFUNDED'
    const related=resource.supplementary_data?.related_ids
    const captureId=refund ? related?.capture_id || resource.links?.find((l:{rel:string})=>l.rel==='up')?.href?.match(/\/captures\/([A-Z0-9]+)\/?$/)?.[1] : resource.id
    if (!event.id || !captureId || !/^[A-Z0-9]+$/.test(captureId)) return json({},400)
    // Only call fixed PayPal endpoints, never URLs supplied by an event.
    if (platform) {
      const lookup=db.from('payments').select('paypal_seller_id')
      const {data:attempt,error:lookupError}=await (related?.order_id
        ? lookup.eq('paypal_order_id',related.order_id)
        : resource.custom_id && !refund
          ? lookup.eq('booking_request_id',resource.custom_id).order('created_at',{ascending:false}).limit(1)
          : lookup.eq('paypal_capture_id',captureId)).maybeSingle()
      if (lookupError || !attempt?.paypal_seller_id) throw new Error('Awaiting order')
      api=await paypal(true,attempt.paypal_seller_id)
    }
    const capture=refund ? await api('/v2/payments/captures/'+captureId) : {...resource}
    let orderId=capture.supplementary_data?.related_ids?.order_id || related?.order_id
    if (!orderId) {
      let query=db.from('payments').select('paypal_order_id')
      query=capture.custom_id ? query.eq('booking_request_id',capture.custom_id).order('created_at',{ascending:false}) : query.eq('paypal_capture_id',captureId)
      const {data}=await query.limit(1).single()
      orderId=data?.paypal_order_id
    }
    if (!orderId || !/^[A-Z0-9]+$/.test(orderId)) throw new Error('Missing order')
    const order=await api('/v2/checkout/orders/'+orderId)
    const unit=order.purchase_units?.[0]
    const orderCapture=unit?.payments?.captures?.find((c:{id:string})=>c.id===captureId)
    if (!orderCapture && (refund || kind==='PAYMENT.CAPTURE.COMPLETED')) throw new Error('Order mismatch')
    if(!capture.seller_receivable_breakdown && orderCapture?.seller_receivable_breakdown)
      capture.seller_receivable_breakdown=orderCapture.seller_receivable_breakdown
    const {data,error}=await db.from('payments').select('id,booking_request_id,paypal_seller_id').eq('paypal_order_id',orderId).maybeSingle()
    if (error) throw error
    if (!data) return json({ignored:true})
    if (platform!==Boolean(data.paypal_seller_id) || (platform && unit?.payee?.merchant_id!==data.paypal_seller_id)) return json({},400)
    if (unit.reference_id!==data.id || unit.custom_id!==data.booking_request_id) return json({},400)
    if (!refund) capture.status=kind==='PAYMENT.CAPTURE.DENIED'?'DENIED':'COMPLETED'
    await settle(orderId,capture,order.payer,event)
    return json({received:true})
  } catch {
    return json({error:'Unable to reconcile PayPal event'},503)
  }
}
