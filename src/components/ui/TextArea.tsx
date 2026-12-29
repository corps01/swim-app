import { useId, type TextareaHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'
import { Field } from './Field'
import { controlClass } from './styles'

export function TextArea({ id, label, className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  const generatedId = useId()
  const fieldId = id ?? generatedId
  return <Field id={fieldId} label={label} className={className}>
    <textarea {...props} id={fieldId} className={cn(controlClass, 'h-auto resize-y py-2 focus:border-primary focus:ring-2 focus:ring-primary/20')} />
  </Field>
}
