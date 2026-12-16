import { useId, useRef, useState, type ChangeEvent, type InputHTMLAttributes, type ReactNode } from 'react'
import { Input as CladdInput } from '@cladd-ui/react'
import { cn } from '../../lib/cn'
import { Button } from './Button'
import { MaterialIcon } from './MaterialIcon'
import { Field } from './Field'
import { controlClass } from './styles'

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string
  hint?: ReactNode
  error?: string
  leadingIcon?: ReactNode
  clearable?: boolean
  revealable?: boolean
}

export function Input({
  id,
  label,
  hint,
  error,
  leadingIcon,
  clearable = false,
  revealable = false,
  className,
  type = 'text',
  value,
  onChange,
  disabled,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
  ...props
}: InputProps) {
  const generatedId = useId()
  const fieldId = id ?? generatedId
  const inputRef = useRef<HTMLInputElement>(null)
  const [visible, setVisible] = useState(false)
  const [validationError, setValidationError] = useState<string>()
  const inputType = revealable ? (visible ? 'text' : 'password') : type
  const showClear = clearable && String(value ?? '').length > 0 && !disabled && !props.readOnly
  const displayedError = error ?? validationError

  function validate(input: HTMLInputElement) {
    if (input.validity.valid) return undefined
    if (input.validity.valueMissing) return `${label ?? 'This field'} is required.`
    if (input.validity.rangeUnderflow) return `Enter a value of at least ${input.min}.`
    if (input.validity.rangeOverflow) return `Enter a value no greater than ${input.max}.`
    if (input.validity.stepMismatch) return 'Enter a valid number.'
    if (input.validity.typeMismatch) return `Enter a valid ${type}.`
    return 'Check this field.'
  }

  function clearValue() {
    inputRef.current?.focus()
    setValidationError(undefined)
    onChange?.({
      target: { value: '' },
      currentTarget: { value: '' },
    } as ChangeEvent<HTMLInputElement>)
  }

  return (
    <Field id={fieldId} label={label} hint={hint} error={displayedError} className={className}>
      <div className="relative flex w-full min-w-0 items-center">
        <CladdInput
          {...props}
          className="w-full"
          inputId={fieldId}
          type={inputType}
          value={typeof value === 'string' || typeof value === 'number' ? value : value?.join(', ')}
          disabled={disabled}
          icon={leadingIcon}
          inputRef={inputRef}
          inputComponentProps={{
            'aria-invalid': displayedError ? true : ariaInvalid,
            'aria-describedby': displayedError
              ? [ariaDescribedBy, `${fieldId}-error`].filter(Boolean).join(' ')
              : ariaDescribedBy,
          }}
          // Keep validation in our compact label/border treatment; Cladd's forced
          // invalid focus ring is visually heavy and makes the field look selected.
          valid={true}
          onChange={(nextValue, event) => onChange?.({ ...event, target: { ...event.target, value: nextValue }, currentTarget: { ...event.currentTarget, value: nextValue } } as ChangeEvent<HTMLInputElement>)}
          onBlur={(event) => {
            setValidationError(validate(event.currentTarget))
            props.onBlur?.(event)
          }}
          inputMode={props.inputMode ?? (type === 'number' ? 'decimal' : undefined)}
          step={type === 'number' && props.step == null ? '0.01' : props.step}
          inputClassName={cn(
            controlClass,
            inputType === 'password' && 'tracking-widest placeholder:tracking-normal',
            (showClear || revealable) && 'pr-14',
            showClear && revealable && 'pr-24',
            displayedError && 'border border-error',
          )}
        />
        {showClear || revealable ? (
          <div className="absolute right-1 top-1/2 flex -translate-y-1/2">
            {showClear ? (
              <Button variant="icon" aria-label={label ? `Clear ${label.toLowerCase()}` : 'Clear text'} onClick={clearValue}>
                <MaterialIcon name="close" size={18} />
              </Button>
            ) : null}
            {revealable ? (
              <Button
                variant="icon"
                aria-label={visible ? 'Hide password' : 'Show password'}
                aria-pressed={visible}
                disabled={disabled}
                onClick={() => setVisible((current) => !current)}
              >
                <MaterialIcon name={visible ? 'visibility_off' : 'visibility'} size={20} />
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </Field>
  )
}
