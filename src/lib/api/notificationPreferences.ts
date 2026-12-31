import { formatAppError } from '../errors'
import { getSupabaseClient } from '../supabase'
import {
  defaultNotificationPreferences,
  isNotifyBeforeHours,
  type NotificationPreferences,
} from '../../types/settings'

function settingsError(error: unknown): Error {
  return new Error(formatAppError(error))
}

function parsePreferences(userId: string, row: Record<string, unknown>): NotificationPreferences {
  const defaults = defaultNotificationPreferences(userId)
  return {
    userId,
    notifyBeforeHours: isNotifyBeforeHours(row.notify_before_hours)
      ? row.notify_before_hours
      : defaults.notifyBeforeHours,
    inAppEnabled: typeof row.in_app_enabled === 'boolean' ? row.in_app_enabled : undefined,
    pushNotificationsEnabled:
      typeof row.push_notifications_enabled === 'boolean'
        ? row.push_notifications_enabled
        : defaults.pushNotificationsEnabled,
    dailyAgendaSummaryEnabled: false,
    reminderFrequency: 'per_session',
  }
}

/** Returns the saved row, or defaults when the account has no row yet. */
export async function fetchNotificationPreferences(userId: string): Promise<NotificationPreferences> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('notification_preferences')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw settingsError(error)
  if (!data) return defaultNotificationPreferences(userId)
  return parsePreferences(userId, data as Record<string, unknown>)
}

export async function saveNotificationPreferences(
  preferences: NotificationPreferences,
): Promise<NotificationPreferences> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('notification_preferences')
    .upsert(
      {
        user_id: preferences.userId,
        notify_before_hours: preferences.notifyBeforeHours,
        in_app_enabled: preferences.inAppEnabled,
        push_notifications_enabled: preferences.pushNotificationsEnabled,
        daily_agenda_summary_enabled: false,
        reminder_frequency: 'per_class',
      },
      { onConflict: 'user_id' },
    )
    .select('*')
    .single()

  if (error) throw settingsError(error)
  return parsePreferences(preferences.userId, data as Record<string, unknown>)
}

// ---- Channels, quiet hours and single notifications (migration 69) ----
export type MessageChannel = 'in_app' | 'push' | 'email' | 'sms'
export interface KindPreference extends Record<MessageChannel, boolean> {
  /** Registry name: resolveEvent(kind, role) gives its title and category. */
  kind: string
  /** A service notice. It always reaches the inbox, so show in-app as on and fixed. */
  required: boolean
  /** The only channels this kind can use. */
  channels: MessageChannel[]
}
export interface MessagePreferences {
  /** Account-wide switches. A kind is sent on a channel only when both this and its own switch are on. */
  channels: Record<MessageChannel, boolean>
  /** Email and text start off. `consent_at` is when the person turned the channel on. */
  email: { address: string | null; verified: boolean; consent_at: string | null }
  sms: { phone: string | null; verified: boolean; consent_at: string | null }
  /** Push, email and texts wait until `end`. Equal times mean no quiet hours. A null time zone uses the course's. */
  quiet: { start: string; end: string; timezone: string | null }
  /** The kinds for this account's role. */
  kinds: KindPreference[]
}

async function preferenceCall(name: string, args: Record<string, unknown> = {}): Promise<MessagePreferences> {
  const { data, error } = await getSupabaseClient().rpc(name, args)
  if (error) throw settingsError(error)
  return data as MessagePreferences
}
export const fetchMessagePreferences = () => preferenceCall('get_message_preferences')
/** Turning on email or texts records consent, and needs a confirmed address or number. Every save returns the new settings. */
export const saveMessageChannel = (channel: MessageChannel, on: boolean) => preferenceCall('set_message_channel', { p_channel: channel, p_on: on })
/** Several kinds at once, so a screen can show one switch per group. */
export const saveMessageKinds = (kinds: string[], channel: MessageChannel, on: boolean) => preferenceCall('set_message_kinds', { p_kinds: kinds, p_channel: channel, p_on: on })
/** Times as HH:MM. Pass the device time zone: Intl.DateTimeFormat().resolvedOptions().timeZone. */
export const saveQuietHours = (start: string, end: string, timezone: string) => preferenceCall('set_quiet_hours', { p_start: start, p_end: end, p_timezone: timezone })

/** Supabase Auth texts a code. Needs a phone provider in the project's Auth settings. Phone in E.164, such as +13055550100. */
export async function requestPhoneCode(phone: string): Promise<void> {
  const { error } = await getSupabaseClient().auth.updateUser({ phone })
  if (error) throw settingsError(error)
}
export async function confirmPhoneCode(phone: string, token: string): Promise<void> {
  const { error } = await getSupabaseClient().auth.verifyOtp({ phone, token, type: 'phone_change' })
  if (error) throw settingsError(error)
}
