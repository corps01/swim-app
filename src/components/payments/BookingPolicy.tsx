export function BookingPolicy({accepted,onChange}:{accepted:boolean;onChange:(value:boolean)=>void}){
  return <label className="flex min-w-0 items-start gap-3 rounded-xl bg-[#EFF8FF] p-3 text-sm text-[#0B2545]">
    <input type="checkbox" className="mt-1 size-5 shrink-0 accent-[#0284C7]" checked={accepted}
      required onChange={event=>onChange(event.target.checked)}/>
    <span>I agree to the selected weekly Session time and the listed booking price.
      Approval reserves the spot. Cancelling enrollment does not automatically refund a payment.</span>
  </label>
}
