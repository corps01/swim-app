import { formatAppError } from '../../lib/errors'
import { AlertMessage } from '../ui'
import { ActionButton } from '../ui/ActionButton'

export function LoadError({ error, retry }: { error: unknown; retry: () => void }) {
  return <div className="grid justify-items-start gap-2"><AlertMessage>{formatAppError(error)}</AlertMessage><ActionButton variant="secondary" onClick={retry}>Try again</ActionButton></div>
}
