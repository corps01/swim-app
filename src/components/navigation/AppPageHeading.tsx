import { ChevronLeft } from 'lucide-react'

export function AppPageHeading({
  title,
  onBack,
}: {
  title: string
  onBack?: () => void
}) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 flex h-full items-center py-1 sm:py-2 md:py-1">
      {onBack ? <button
        type="button"
        aria-label="Go back"
        title="Go back"
        onClick={onBack}
        className="pointer-events-auto ml-3 inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-container-lowest text-on-surface shadow-sm ring-1 ring-inset ring-on-surface/10 hover:bg-surface-dim active:bg-surface-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <ChevronLeft aria-hidden="true" className="size-7" strokeWidth={2.5} />
      </button> : null}
      <h1 className={`pointer-events-none absolute ${onBack ? 'left-16' : 'left-12'} right-24 sm:left-1/2 sm:right-auto sm:max-w-[calc(100%-16rem)] sm:-translate-x-1/2 line-clamp-2 break-words text-center text-base font-bold leading-tight tracking-tight text-slate-900 sm:text-lg`}>
        {title}
      </h1>
    </div>
  )
}
