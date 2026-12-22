import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import ts from 'typescript'

// Run the actual entrypoints with only in-memory Auth, database and provider fixtures.
for (const capture of [false,true]) {
  let serve, unit, settled = false, reads = 0
  const payment = {
    id:'p',booking_request_id:'b',gross_amount:75,snapshot:{course:'c',swimmer:'s'},
    paypal_seller_id:null,paypal_order_id:capture?'ABC':null,
  }
  const db = {
    auth:{getUser:()=>({data:{user:{id:'u'}}})},rpc:()=>({data:payment}),
    from(table) {
      reads++
      return {
        select(){return this},eq(){return this},in(){return this},update(){return this},is(){return this},
        single:()=>({data:payment}),
        maybeSingle:()=>({data:table==='booking_requests'
          ? {status:'approved',waivers_acknowledged:{booking_policy_v1:true}} : null}),
      }
    },
  }
  const context = vm.createContext({
    Deno:{serve:fn=>{serve=fn},env:{get:key=>key==='PAYPAL_ENV'?'sandbox':'fixture'}},
    Response,URLSearchParams,createClient:()=>db,
  })
  const evaluate = file => {
    const source = readFileSync('supabase/functions/'+file+'.ts','utf8')
      .replace(/^import .*$/gm,'').replace(/^export /gm,'')
    vm.runInContext(ts.transpile(source,{target:ts.ScriptTarget.ES2022}),context)
  }
  evaluate('_shared/checkoutBody')
  evaluate('_shared/paypal')
  Object.assign(context,{
    sandboxEnabled:()=>true,platformReady:()=>true,
    paypal:()=>async (_,body)=>{
      if(capture)return {id:'ABC',purchase_units:[]}
      unit=body.purchase_units[0]
      return {id:'ABC'}
    },
    settle:()=>{settled=true},
  })
  context.Deno.env.get = key=>key==='PAYPAL_PLATFORM_CLIENT_ID'?undefined:'fixture'
  evaluate('paypal-'+(capture?'capture':'create')+'-order/index')
  const invoke = extra => serve(new Request('https://fixture.invalid',{
    method:'POST',headers:{authorization:'Bearer fixture'},
    body:JSON.stringify({bookingRequestId:'b',...capture?{orderId:'ABC'}:{},...extra}),
  }))
  for(const extra of [{price:0.01},{quantity:0},{quantity:-1},{status:'COMPLETED'}]) {
    assert.equal((await invoke(extra)).status,400)
  }
  assert.equal(reads,0)
  assert.equal((await invoke({})).status,capture?502:200)
  if (!capture) assert.equal(unit.amount.value,'75.00')
  assert.equal(settled,false)
}
console.log('Both handlers rejected altered requests before database reads. Stored price used and missing capture refused.')
