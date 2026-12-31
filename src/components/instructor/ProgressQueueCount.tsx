import { useAppPath } from '../../hooks/useAppPath'
import { useProgressQueue } from '../../hooks/useProgressQueue'
import { INSTRUCTOR_PROGRESS_QUEUE_PATH } from '../../lib/appNavigation'
import { MaterialIcon } from '../ui'

/** Link to the notes still waiting on this device. Shows nothing when there are none. */
export function ProgressQueueCount({ className = '' }: { className?: string }) {
  const { navigate } = useAppPath()
  const { unsent } = useProgressQueue()
  if (!unsent.length) return null
  const stuck = unsent.some(note => note.state === 'failed')
  return <a href={INSTRUCTOR_PROGRESS_QUEUE_PATH} className={`inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-action ${className}`}
    onClick={event => { if (event.metaKey || event.ctrlKey) return; event.preventDefault(); navigate(INSTRUCTOR_PROGRESS_QUEUE_PATH) }}>
    <MaterialIcon name={stuck ? 'error' : 'cloud_upload'} size={20} className={stuck ? 'text-red-600' : 'text-amber-700'} />
    {unsent.length} progress {unsent.length === 1 ? 'note' : 'notes'} not sent
  </a>
}
