import type { ReactNode } from 'react'

interface SectionHeaderProps {
  eyebrow: string
  title: string
  description?: string
  meta?: ReactNode
  action?: ReactNode
}

export function SectionHeader({ eyebrow, title, description, meta, action }: SectionHeaderProps) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-on-surface-variant">{eyebrow}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h2 className="text-headline-md font-extrabold text-on-surface">{title}</h2>
          {meta}
        </div>
        {description ? <p className="mt-1 text-body-sm text-on-surface-variant">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  )
}
