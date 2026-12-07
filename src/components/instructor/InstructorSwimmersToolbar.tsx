import { MaterialIcon } from '../ui'
import { useBranding } from '../../contexts/BrandingContext'

interface InstructorSwimmersToolbarProps {
  search: string
  onSearchChange: (value: string) => void
}

export function InstructorSwimmersToolbar({
  search,
  onSearchChange,
}: InstructorSwimmersToolbarProps) {
  const { branding } = useBranding()
  const showClear = search.trim().length > 0

  return (
    <section className="sticky top-16 z-30 bg-surface/90 py-stack-tight backdrop-blur-md">
      <div className="relative flex w-full items-center">
        <MaterialIcon
          name="search"
          size={22}
          className="pointer-events-none absolute left-4 text-outline"
        />
        <input
          type="search"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          aria-label={`Search ${branding.studentTermPlural}`}
          placeholder={`Search ${branding.studentTermPlural}, parents or courses…`}
          className="h-12 w-full rounded-2xl bg-surface-container-lowest py-0 pl-11 pr-10 text-body-md text-on-surface shadow-[0_2px_12px_rgba(0,100,124,0.04)] outline-none transition-all placeholder:text-outline focus:ring-2 focus:ring-primary/20"
        />
        {showClear ? (
          <button
            type="button"
            aria-label="Clear search"
            className="absolute right-3 flex size-8 items-center justify-center rounded-full text-outline active:bg-surface-container"
            onClick={() => onSearchChange('')}
          >
            <MaterialIcon name="close" size={18} />
          </button>
        ) : null}
      </div>

    </section>
  )
}
