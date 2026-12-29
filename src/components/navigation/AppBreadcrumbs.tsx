import type { BreadcrumbLink } from '../../lib/appBreadcrumbs'
import { MaterialIcon } from '../ui/MaterialIcon'

export function AppBreadcrumbs({ parents, title, onNavigate }: {
  parents: BreadcrumbLink[]
  title: string
  onNavigate: (path: string) => void
}) {
  if (!parents.length) return <h1 className="truncate text-lg font-bold text-on-surface" title={title}>{title}</h1>

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1 lg:gap-2">
        {parents.map(({ href, label }) => (
          <li key={href} className="flex min-w-0 items-center gap-1 lg:gap-2">
            <a href={href} title={label}
              className="inline-flex min-h-11 min-w-0 items-center rounded-lg px-1.5 text-sm font-semibold text-sky-800 hover:bg-surface-container-low hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              onClick={event => {
                if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
                event.preventDefault()
                onNavigate(href)
              }}>
              <span className="truncate">{label}</span>
            </a>
            <MaterialIcon name="chevron_right" size={16} className="text-on-surface-variant" />
          </li>
        ))}
        <li aria-current="page" className="min-w-0">
          <h1 className="truncate text-base font-bold text-on-surface" title={title}>{title}</h1>
        </li>
      </ol>
    </nav>
  )
}
