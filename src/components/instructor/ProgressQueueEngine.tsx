import { App as CapApp } from '@capacitor/app'
import { useEffect } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { startOutbox, syncOutbox } from '../../lib/progressOutbox'

/** Sends the signed-in instructor's saved notes at start, on reconnect and when the app returns to the front. */
export function ProgressQueueEngine() {
  const { user } = useAuth()
  const ownerId = user?.role === 'instructor' ? user.id : null

  useEffect(() => {
    if (!ownerId) return
    const stop = startOutbox(ownerId)
    // Fetched ahead so both screens still open on the web after the connection drops.
    void Promise.all([import('../../pages/instructor/InstructorProgressLogPage'), import('../../pages/instructor/InstructorProgressQueuePage')]).catch(() => undefined)
    const visible = () => { if (document.visibilityState === 'visible') void syncOutbox(true) }
    document.addEventListener('visibilitychange', visible)
    const listener = CapApp.addListener('appStateChange', ({ isActive }) => { if (isActive) void syncOutbox(true) })
    return () => {
      stop()
      document.removeEventListener('visibilitychange', visible)
      void listener.then(handle => handle.remove())
    }
  }, [ownerId])

  return null
}
