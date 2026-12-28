import { LoadingSkeleton } from '../ui/LoadingSkeleton'
import { useEffect, useRef, useState } from 'react'
import { paypalConfig, paypalOrder, type Payment } from '../../lib/api/paypal'

type Buttons={render:(element:HTMLElement)=>Promise<void>;close:()=>Promise<void>}
type SDK={Buttons:(options:Record<string,unknown>)=>Buttons}
const scripts=new Map<string,Promise<SDK>>()
function load({clientId,merchantId,bnCode}:Awaited<ReturnType<typeof paypalConfig>>) {
  const query=new URLSearchParams({currency:'USD',intent:'capture',components:'buttons','client-id':clientId})
  if(merchantId) query.set('merchant-id',merchantId)
  const key=query.toString()
  const cached=scripts.get(key)
  if(cached) return cached
  const loading=new Promise<SDK>((resolve,reject)=>{
    const script=document.createElement('script')
    const namespace='paypal'+(merchantId || 'Demo')
    script.dataset.namespace=namespace
    if(bnCode) script.dataset.partnerAttributionId=bnCode
    script.src='https://www.paypal.com/sdk/js?'+key
    script.onload=()=>{
      const sdk=(window as unknown as Record<string,SDK>)[namespace]
      if(sdk) resolve(sdk)
      else reject(new Error('PayPal failed to load.'))
    }
    script.onerror=()=>reject(new Error('PayPal failed to load.'))
    document.head.append(script)
  })
  scripts.set(key,loading)
  void loading.catch(()=>scripts.delete(key))
  return loading
}

export function PayPalButton({booking,onPaid}:{booking:string;onPaid:(payment:Payment)=>void}){
  const container=useRef<HTMLDivElement>(null)
  const callback=useRef(onPaid)
  const [message,set]=useState('Loading PayPal…')
  const [attempt,retry]=useState(0)
  useEffect(()=>{callback.current=onPaid},[onPaid])
  useEffect(()=>{
    let active=true,buttons:Buttons|undefined
    const failed=()=>{if(active)set('Payment could not be confirmed. Check Payments before retrying.')}
    async function mount(){
      const config=await paypalConfig(booking)
      if(!active) return
      const api=await load(config)
      if(!active || !container.current) return
      buttons=api.Buttons({
        createOrder:async()=>{
          set('Opening PayPal…')
          return (await paypalOrder(booking,config.merchantId)).orderId
        },
        onApprove:async({orderID}:{orderID:string},actions:{restart:()=>Promise<void>})=>{
          set('Confirming payment…')
          try{
            const result=await paypalOrder(booking,config.merchantId,orderID)
            if(result.retry) return actions.restart()
            if(!active) return
            if(result.payment.receipt_number) callback.current(result.payment)
            else set(result.payment.status==='pending'?'Payment processing. Check Payments for confirmation.':'Payment declined. Try again.')
          }catch{failed()}
        },
        onCancel:()=>{if(active)set('Checkout cancelled. Your booking is still unpaid.')},
        onError:failed,
      })
      await buttons.render(container.current)
      if(active)set('')
    }
    void mount().catch(e=>{if(active){set(e.message || 'PayPal unavailable.')}})
    return ()=>{active=false;void buttons?.close().catch(()=>undefined)}
  },[booking,attempt])
  return <div><div ref={container} key={attempt}/>{message === 'Loading PayPal…' ? <LoadingSkeleton label={message}><div className="h-12 w-full rounded-lg bg-slate-200" /></LoadingSkeleton> : <p role="status">{message}</p>}
    {message && !message.endsWith('…') && <button type="button" className="min-h-11 font-semibold text-sky-800 underline" onClick={()=>retry(x=>x+1)}>Reload checkout</button>}</div>
}
