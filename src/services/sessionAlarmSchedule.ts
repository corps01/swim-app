import { fetchNotificationPreferences } from '../lib/api/notificationPreferences'
import { fetchUpcomingSessionAlarms } from '../lib/api/sessionAlarmSchedule'
import { syncSessionReminders } from './localNotifications'

export { fetchUpcomingSessionAlarms }

/** Replace this device's Session alarms after the family's schedule changes. Does nothing in a browser. */
export async function refreshSessionAlarms(userId: string): Promise<void> {
  const preferences = await fetchNotificationPreferences(userId)
  const wanted = preferences.pushNotificationsEnabled && preferences.reminderFrequency === 'per_session'
  await syncSessionReminders(wanted ? await fetchUpcomingSessionAlarms() : [], preferences.notifyBeforeHours)
}
