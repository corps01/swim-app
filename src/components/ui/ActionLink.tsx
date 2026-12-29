import type { ComponentPropsWithoutRef } from 'react'
import { Button as CladdButton } from '@cladd-ui/react'
import { cn } from '../../lib/cn'
import { secondaryButtonAppearance } from './styles'

export function ActionLink({ className, ...props }: ComponentPropsWithoutRef<'a'>) {
  return <CladdButton as="a" size="xl" variant="solid" outline={false}
    className={cn('inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-semibold shadow-none [&>span]:!px-0', secondaryButtonAppearance, className)}
    {...props} />
}
