import { MaterialIcon } from '../ui'
import { useBranding } from '../../contexts/BrandingContext'

interface InstructorSwimmersToolbarProps {
  familyView?: boolean
  search: string
  onSearchChange: (value: string) => void
}

export function InstructorSwimmersToolbar({
  familyView = false,
  search,
  onSearchChange,
}: InstructorSwimmersToolbarProps) {
  const { branding } = useBranding()
  const showClear = search.trim().length > 0

  return (
    <section className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-30 bg-surface/90 py-2 backdrop-blur-md">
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
          placeholder={familyView ? `Search ${branding.studentTermPlural} or courses…` : `Search ${branding.studentTermPlural} or parents…`}
          className="h-12 w-full rounded-lg border border-slate-300 bg-surface-container-lowest py-0 pl-11 pr-12 text-base text-on-surface outline-none transition-all placeholder:text-outline"
        />
        {showClear ? (
          <button
            type="button"
            aria-label="Clear search"
            className="absolute right-1 flex size-11 items-center justify-center rounded-full text-outline active:bg-surface-container"
            onClick={() => onSearchChange('')}
          >
            <MaterialIcon name="close" size={18} />
          </button>
        ) : null}
      </div>

    </section>
  )
}
