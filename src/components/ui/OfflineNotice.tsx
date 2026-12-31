import { useOnline } from '../../hooks/useOnline'
import { MaterialIcon } from './MaterialIcon'

/** One line under the header of every signed-in screen. The live region stays mounted so the change is announced. */
export function OfflineNotice({ children }: { children: string }) {
  const online = useOnline()
  return <div role="status">
    {online ? null : <p className="flex items-start gap-2.5 bg-slate-100 px-margin-screen py-3 lg:px-8 text-sm text-slate-900">
      <MaterialIcon name="cloud_off" size={20} className="shrink-0 text-amber-700" />
      <span className="min-w-0"><strong>{navigator.onLine ? 'Can’t connect right now.' : 'You’re offline.'}</strong> {children}</span>
    </p>}
  </div>
}
