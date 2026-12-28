import type { ReactNode } from 'react'

interface SectionHeaderProps {
  title: string
  description?: string
  meta?: ReactNode
  action?: ReactNode
}

export function SectionHeader({ title, description, meta, action }: SectionHeaderProps) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-headline-md font-bold text-on-surface">{title}</h2>
          {meta}
        </div>
        {description ? <p className="mt-1 text-body-sm text-on-surface-variant">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  )
}
