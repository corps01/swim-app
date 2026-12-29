import { CheckboxField } from '../ui/CheckboxField'

export function BookingPolicy({accepted,onChange}:{accepted:boolean;onChange:(value:boolean)=>void}){
  return <CheckboxField checked={accepted} required onChange={onChange} className="flex min-w-0 items-start gap-3 rounded-xl bg-aqua-mist p-3 text-sm text-primary">
    I agree to the selected weekly Session time and the listed booking price.
      Approval reserves the spot. Cancelling enrollment does not automatically refund a payment.
  </CheckboxField>
}
