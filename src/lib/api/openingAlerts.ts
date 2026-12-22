import { getSupabaseClient } from '../supabase'
import { formatAppError } from '../errors'

export type TimeWindow = { start: string; end: string }
export interface Preferences {
  locations: string[]
  days: number[]
  windows: TimeWindow[]
}
export type FamilyList = {
  id: string
  name: string
  published: boolean
  choices: { id: string; name: string }[]
  inbox: boolean
} & ({joined: true} & Preferences | {joined: false})
export type Opening = {
  preference: string
  course: string
  rule: string
  name: string
  venue: string | null
  zone: string
  day: number
  start: string
  end: string
  from: string
  until: string | null
  places: number
}
export interface OpeningReview {
  published: boolean
  families: (Preferences & {id: string; name: string})[]
  matches: Opening[]
}

async function rpc<T>(name: string, params = {}): Promise<T> {
  const {data, error} = await getSupabaseClient().rpc(name, params)
  if (error) throw new Error(formatAppError(error))
  return data as T
}
export const familyLists = (teacher?: string) =>
  rpc<FamilyList[]>('family_opening_preferences', {p_teacher: teacher ?? null})
export const saveList = (teacher: string, preferences: Preferences) =>
  rpc<void>('save_opening_preferences', {p_teacher: teacher, p_locations: preferences.locations,
    p_days: preferences.days, p_windows: preferences.windows})
export const leaveList = (teacher: string) => rpc<void>('leave_opening_waitlist', {p_teacher: teacher})
export const reviewOpenings = () => rpc<OpeningReview>('instructor_opening_review')
export function approveOpening({course,rule,preference,...snapshot}: Opening) {
  return rpc<boolean>('approve_opening_alert', {
    p_course: course, p_rule: rule, p_preference: preference, p_start: snapshot.start, p_snapshot: snapshot,
  })
}

export interface TodayOpening {
  notice: string
  course: string
  rule: string
  name: string
  teacher: string
  venue: string | null
  day: number
  starts: string
  ends: string
  timezone: string
  season: string
  students: string[]
}

export const fetchTodayOpenings = () => rpc<TodayOpening[]>('family_today_openings')
