import { useAppPath } from '../../hooks/useAppPath'
import { instructorFamilyPath } from '../../lib/appNavigation'
import { cn } from '../../lib/cn'
import { MaterialIcon } from '../ui'

/** Opens this instructor's record for a family. */
export function FamilyLink({ parentId, name, className }: { parentId: string; name: string; className?: string }) {
  const { navigate } = useAppPath()
  const path = instructorFamilyPath(parentId)
  return <a href={path} aria-label={`Family record: ${name}`}
    onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return; event.preventDefault(); navigate(path) }}
    className={cn('inline-flex min-h-11 min-w-0 max-w-full items-center gap-1.5 rounded-lg text-sm font-semibold text-sky-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary', className)}>
    <MaterialIcon name="family_restroom" size={18} className="shrink-0" /><span className="min-w-0 break-words">{name}</span>
  </a>
}
