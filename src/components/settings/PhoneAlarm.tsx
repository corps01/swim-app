import { useAutosave } from '../../hooks/useAutosave'
import { useLoaded } from '../../hooks/useLoaded'
import { fetchNotificationPreferences, saveNotificationPreferences } from '../../lib/api/notificationPreferences'
import { refreshSessionAlarms } from '../../services/sessionAlarmSchedule'
import { NOTIFY_BEFORE_HOURS_OPTIONS } from '../../types/settings'
import { LoadError } from '../messages/LoadError'
import { AlertMessage, SectionCard } from '../ui'
import { SkeletonRows } from '../ui/LoadingSkeleton'

/** When the phone app's own alarm goes off before a Session. It follows the push switch. */
export function PhoneAlarm({ userId, push }: { userId: string; push: boolean }) {
  const loaded = useLoaded(userId, () => fetchNotificationPreferences(userId))
  const { value, message, error, change } = useAutosave(loaded.data)
  return <SectionCard title="Phone alarm" icon="alarm" description={push ? 'How long before a Session the phone app alerts you.' : 'Off while push notifications are off.'}>
    {!value ? loaded.error ? <LoadError error={loaded.error} retry={loaded.reload} /> : <SkeletonRows label="Loading phone alarm" count={1} />
      : <div role="radiogroup" aria-label="Phone alarm" className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {NOTIFY_BEFORE_HOURS_OPTIONS.map(option => <label key={option.value} className="flex min-h-11 cursor-pointer items-center">
          <input type="radio" name="notify-before-hours" className="peer sr-only" checked={value.notifyBeforeHours === option.value} disabled={!push}
            onChange={() => change(current => ({ ...current, notifyBeforeHours: option.value }),
              // The push switch above saves separately, so its current value goes along unchanged.
              async current => {
                const saved = await saveNotificationPreferences({ ...current, notifyBeforeHours: option.value, inAppEnabled: undefined, pushNotificationsEnabled: push })
                await refreshSessionAlarms(userId).catch(() => undefined)
                return saved
              }, `Alarm set to ${option.label} before.`)} />
          <span className="w-full rounded-lg border border-control-border bg-surface px-4 py-2.5 text-center text-sm font-semibold text-primary peer-checked:border-primary peer-checked:bg-primary peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary peer-disabled:opacity-50">{option.label}</span>
        </label>)}
      </div>}
    {error && <AlertMessage className="mt-3">{error}</AlertMessage>}
    <p role="status" className="mt-2 text-sm text-slate-600">{message}</p>
  </SectionCard>
}
