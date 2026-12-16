import { useEffect, useRef, useState } from 'react'
import { paypalClientId, paypalOrder, type Payment } from '../../lib/api/paypal'

type Buttons={render:(element:HTMLElement)=>Promise<void>;close:()=>Promise<void>}
type SDK={Buttons:(options:Record<string,unknown>)=>Buttons}
let loading:Promise<SDK>|undefined
async function load(){
  const id=await paypalClientId()
  if(!id) throw new Error('PayPal is not configured.')
  if(!loading) loading=new Promise<SDK>((resolve,reject)=>{
    const script=document.createElement('script')
    script.src='https://www.paypal.com/sdk/js?currency=USD&intent=capture&components=buttons&client-id='+encodeURIComponent(id)
    script.onload=()=>{
      const sdk=(window as Window & {paypal?:SDK}).paypal
      if(sdk) resolve(sdk)
      else reject(new Error('PayPal failed to load.'))
    }
    script.onerror=()=>reject(new Error('PayPal failed to load.'))
    document.head.append(script)
  })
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
      const api=await load()
      if(!active || !container.current) return
      buttons=api.Buttons({
        createOrder:async()=>{
          set('Opening PayPal…')
          return (await paypalOrder(booking)).orderId
        },
        onApprove:async({orderID}:{orderID:string},actions:{restart:()=>Promise<void>})=>{
          set('Confirming payment…')
          try{
            const result=await paypalOrder(booking,orderID)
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
    void mount().catch(e=>{if(active){loading=undefined;set(e.message || 'PayPal unavailable.')}})
    return ()=>{active=false;void buttons?.close().catch(()=>undefined)}
  },[booking,attempt])
  return <div><div ref={container} key={attempt}/><p role="status">{message}</p>
    {message && !message.endsWith('…') && <button type="button" className="underline" onClick={()=>retry(x=>x+1)}>Reload checkout</button>}</div>
}
