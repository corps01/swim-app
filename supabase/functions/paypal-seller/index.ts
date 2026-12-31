import { db, json, paypal, sandboxEnabled, secret, verifySeller, platformReady } from '../_shared/paypal.ts'

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return json({})
  if (req.method === 'GET') return new Response('Return to Deep Goal and click Check connection to confirm your PayPal account.')
  if (req.method !== 'POST' || !sandboxEnabled()) return json({},405)
  try {
    const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
    if (!token) return json({},401)
    const {data:{user}} = await db.auth.getUser(token)
    if (!user) return json({},401)
    const {data:profile} = await db.from('profiles').select('role').eq('id',user.id).single()
    if (profile?.role !== 'instructor') return json({},403)
    if (!platformReady()) return json({state:'setup'})
    const {action,consent} = await req.json()
    const sellers = () => db.from('paypal_sandbox_sellers')
    const {data:row,error} = await sellers().select('*').eq('instructor_id',user.id).maybeSingle()
    if (error) throw error
    if (action === 'start' && consent === true && !row?.merchant_id) {
      const tracking = crypto.randomUUID()
      const api = await paypal(true)
      const referral = await api('/v2/customer/partner-referrals',{
        tracking_id:tracking,
        partner_config_override:{
          return_url:secret('SUPABASE_URL')+'/functions/v1/paypal-seller',
          return_url_description:'Return to Deep Goal and check your connection',
        },
        operations:[{operation:'API_INTEGRATION',api_integration_preference:{
          rest_api_integration:{integration_method:'PAYPAL',integration_type:'THIRD_PARTY',
            third_party_details:{features:['PAYMENT','REFUND']}},
        }}],
        products:['EXPRESS_CHECKOUT'],
        legal_consents:[{type:'SHARE_DATA_CONSENT',granted:true}],
      })
      const url = new URL(referral.links?.find((link:{rel:string})=>link.rel==='action_url')?.href)
      if (url.origin !== 'https://www.sandbox.paypal.com') throw new Error('Invalid referral')
      const next = {tracking_id:tracking,started_at:new Date().toISOString()}
      const write = row ? sellers().update(next).eq('tracking_id',row.tracking_id).is('merchant_id',null)
        : sellers().insert({...next,instructor_id:user.id})
      const {error:saveError} = await write.select('tracking_id').single()
      if (saveError) throw saveError
      return json({state:'pending',url:url.href})
    }
    if (!row) return json({state:'disconnected'})
    const id = await verifySeller(row)
    if (!id) return json({state:row.merchant_id?'restricted':'pending'})
    const {error:updateError} = await sellers().update({merchant_id:id,verified_at:new Date().toISOString()})
      .eq('tracking_id',row.tracking_id).select('merchant_id').single()
    if (updateError) return json({state:updateError.code==='23505'?'duplicate':'pending'})
    return json({state:'connected',merchantId:id})
  } catch {
    return json({state:'unavailable'})
  }
})
