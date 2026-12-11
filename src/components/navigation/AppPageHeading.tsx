import { MaterialIcon } from '../ui'

export function AppPageHeading({
  title,
  onBack,
}: {
  title: string
  onBack: () => void
}) {
  return (
    <div className="flex min-w-0 w-full items-center gap-1 py-1 sm:py-2 md:py-1">
      <button
        type="button"
        aria-label="Go back"
        title="Go back"
        onClick={onBack}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white/80 text-sky-800 transition-colors hover:border-slate-300 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-800 focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:bg-slate-100"
      >
        <MaterialIcon name="chevron_left" size={19} />
      </button>
      <h1 className="min-w-0 truncate whitespace-nowrap text-base font-bold leading-tight tracking-tight text-slate-900 sm:text-lg">
        {title}
      </h1>
    </div>
  )
}
