import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'

/** One upcoming Session. Never add entry details: the device keeps alarms after access ends. */
export interface UpcomingSessionAlarm {
  courseId: string
  childId: string
  childName: string
  /** YYYY-MM-DD in `timeZone`, not the device timezone. */
  sessionDate: string
  startsAt: string
  /** IANA zone from `courses.timezone`. */
  timeZone: string
}

// Keep installed notification/channel identifiers stable across the terminology rename.
const SESSION_ALARM_KIND = 'class-reminder'
const SESSION_ALARM_CHANNEL = 'class-reminders'
/** Reserved int range so we only cancel alarms this app scheduled. */
const ID_BASE = 1_100_000_000
const ID_SPAN = 900_000_000
/** iOS keeps at most 64 pending local notifications. */
const MAX_PENDING = 60

export interface ForegroundReminder {
  title: string
  body: string
}

type ForegroundHandler = (reminder: ForegroundReminder) => void

let foregroundListening = false
let channelReady = false

function isNative(): boolean {
  return Capacitor.isNativePlatform()
}

function isSessionAlarmId(id: number): boolean {
  return id >= ID_BASE && id < ID_BASE + ID_SPAN
}

function alarmId(session: UpcomingSessionAlarm): number {
  const input = `${session.courseId}:${session.childId}:${session.sessionDate}`
  let hash = 0
  for (let index = 0; index < input.length; index += 1) {
    hash = (Math.imul(hash, 31) + input.charCodeAt(index)) >>> 0
  }
  return ID_BASE + (hash % ID_SPAN)
}

async function ensureAndroidChannel(): Promise<void> {
  if (channelReady || Capacitor.getPlatform() !== 'android') return
  await LocalNotifications.createChannel({
    id: SESSION_ALARM_CHANNEL,
    name: 'Session reminders',
    description: 'Reminders before a session',
    importance: 4,
    visibility: 1,
    vibration: true,
  })
  channelReady = true
}

/** Ask for notification permission. No-op in a browser. */
export async function requestLocalNotificationPermissions(): Promise<boolean> {
  if (!isNative()) return false
  await ensureAndroidChannel()
  const current = await LocalNotifications.checkPermissions()
  const status = current.display === 'granted' ? current : await LocalNotifications.requestPermissions()
  return status.display === 'granted'
}

/**
 * Show an in-app banner when a session alarm arrives while the app is open.
 * Native only. Safe to call more than once.
 */
export function listenForForegroundReminders(onReminder: ForegroundHandler): void {
  if (!isNative() || foregroundListening) return
  foregroundListening = true
  void LocalNotifications.addListener('localNotificationReceived', (notification) => {
    onReminder({
      title: notification.title ?? 'Upcoming session',
      body: notification.body ?? '',
    })
  })
}

/**
 * Drop previously scheduled session alarms, then schedule `session start − notifyBeforeHours`
 * for each upcoming session. Cancelled or dropped sessions disappear because every
 * session alarm is cleared before the new set is written.
 */
export async function syncSessionReminders(
  upcomingSessions: UpcomingSessionAlarm[],
  notifyBeforeHours: number,
): Promise<void> {
  if (!isNative()) return
  const allowed = await requestLocalNotificationPermissions()
  if (!allowed) return

  const pending = await LocalNotifications.getPending()
  const stale = pending.notifications.filter((notification) => {
    if (isSessionAlarmId(notification.id)) return true
    const extra = notification.extra
    return Boolean(
      extra && typeof extra === 'object' && (extra as { kind?: string }).kind === SESSION_ALARM_KIND,
    )
  })
  if (stale.length > 0) {
    await LocalNotifications.cancel({ notifications: stale.map((notification) => ({ id: notification.id })) })
  }

  const now = Date.now()
  const byId = new Map<number, { at: Date; title: string; body: string; extra: Record<string, string> }>()

  for (const session of upcomingSessions) {
    const startsAt = new Date(session.startsAt)
    if (Number.isNaN(startsAt.getTime())) continue
    const triggerAt = new Date(startsAt.getTime() - notifyBeforeHours * 3_600_000)
    if (triggerAt.getTime() <= now + 5_000) continue

    // The alarm can ring the day before, so it names the date.
    const startLabel = new Intl.DateTimeFormat(undefined, {
      timeZone: session.timeZone,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    }).format(startsAt)
    const childName = session.childName.trim() || 'your student'
    const id = alarmId(session)
    const existing = byId.get(id)
    if (existing && existing.at.getTime() <= triggerAt.getTime()) continue

    byId.set(id, {
      at: triggerAt,
      title: `Session for ${childName}`,
      body: `Starts ${startLabel}. Complete the check-in that day.`,
      extra: {
        kind: SESSION_ALARM_KIND,
        courseId: session.courseId,
        childId: session.childId,
        sessionDate: session.sessionDate,
      },
    })
  }

  const next = [...byId.entries()]
    .sort((left, right) => left[1].at.getTime() - right[1].at.getTime())
    .slice(0, MAX_PENDING)

  if (next.length === 0) return

  await LocalNotifications.schedule({
    notifications: next.map(([id, alarm]) => ({
      id,
      title: alarm.title,
      body: alarm.body,
      schedule: { at: alarm.at, allowWhileIdle: true },
      channelId: SESSION_ALARM_CHANNEL,
      extra: alarm.extra,
    })),
  })
}
