import type { ReactNode } from 'react'

export function LoadingSkeleton({ label, className, children, inline = false }: {
  label: string
  className?: string
  children: ReactNode
  inline?: boolean
}) {
  const Container = inline ? 'span' : 'div'
  return (
    <Container aria-busy="true" className={className}>
      <span role="status" className="sr-only text-ocean-navy">{label}</span>
      <Container aria-hidden="true" className="block animate-pulse motion-reduce:animate-none">{children}</Container>
    </Container>
  )
}

export function SkeletonCards({ label, count = 2, className, gridClassName = 'grid gap-3', layout = 'session' }: {
  label: string
  count?: number
  gridClassName?: string
  layout?: 'course' | 'student' | 'studentSummary' | 'session'
  className?: string
}) {
  return (
    <LoadingSkeleton label={label} className={className}>
      <div className={gridClassName}>
        {Array.from({ length: count }, (_, index) => (
          <div key={index} className="overflow-hidden rounded-xl bg-slate-50">
            {layout === 'course' ? (
              <>
                <div className="bg-slate-200/75 p-4"><div className="h-6 w-2/5 rounded-lg bg-slate-200" /></div>
                <div className="space-y-3 p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="h-12 rounded-lg bg-slate-200" />
                    <div className="h-12 rounded-lg bg-slate-200" />
                  </div>
                  <div className="h-3 w-1/3 rounded-lg bg-slate-200/75" />
                  <div className="h-8 w-36 rounded-lg bg-slate-200/75" />
                </div>
              </>
            ) : (
              <div className={layout === 'studentSummary' ? 'flex items-center justify-between gap-3 p-5' : 'space-y-3 p-4'}>
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="size-10 shrink-0 rounded-lg bg-slate-200/75" />
                  <div className="w-2/5 space-y-2">
                    <div className="h-5 rounded-lg bg-slate-200/75" />
                    {layout === 'studentSummary' && <div className="h-3 rounded-lg bg-slate-200" />}
                  </div>
                </div>
                {layout === 'studentSummary' ? <div className="h-7 w-16 shrink-0 rounded-lg bg-slate-200/75" />
                  : layout === 'student' ? <div className="space-y-2"><div className="h-4 w-1/2 rounded-lg bg-slate-200" /><div className="h-4 w-2/3 rounded-lg bg-slate-200" /></div>
                    : <div className="h-9 rounded-lg bg-slate-200" />}
              </div>
            )}
          </div>
        ))}
      </div>
    </LoadingSkeleton>
  )
}

export function SkeletonRows({ label, count = 3, className }: {
  label: string
  count?: number
  className?: string
}) {
  return (
    <LoadingSkeleton label={label} className={className}>
      <div className="grid gap-2">
        {Array.from({ length: count }, (_, index) => (
          <div key={index} className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 p-3">
            <div className="size-9 rounded-lg bg-slate-200/75" />
            <div className="min-w-28 flex-1 space-y-2">
              <div className="h-3 w-1/2 rounded-lg bg-slate-200/75" />
              <div className="h-3 w-2/3 rounded-lg bg-slate-200" />
            </div>
            <div className="h-8 w-20 rounded-lg bg-slate-200/75" />
          </div>
        ))}
      </div>
    </LoadingSkeleton>
  )
}

export function SkeletonLine({ label }: { label: string }) {
  return (
    <LoadingSkeleton inline label={label} className="inline-block w-32 max-w-full align-middle">
      <span className="block h-3 rounded-full bg-slate-200" />
    </LoadingSkeleton>
  )
}
