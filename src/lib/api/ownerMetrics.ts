import { formatAppError } from '../errors'
import { getSupabaseClient } from '../supabase'
import type { InstructorSession } from './schedule'

async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabaseClient().rpc(name, args)
  if (error) throw new Error(formatAppError(error))
  return data as T
}

export type OwnerFigure = 'enrollment' | 'workload' | 'outstanding' | 'revenue'
export type MoneyLine = 'session_due' | 'booking_due' | 'credit' | 'session_paid' | 'booking_paid' | 'session_recorded'
export interface OutstandingLine { line: MoneyLine; currency: string; count: number; amount: number; recorded: number; overdue: number }
export interface RevenueLine { line: MoneyLine; currency: string; count: number; collected: number; refunded: number; net: number; fees: number | null }
/** Definitions are in migration 68. Session plans and booking payments are separate lines, one per currency. */
export interface OwnerMetrics {
  enrollment: { students: number; places: number; one_time: number }
  outstanding: OutstandingLine[]; revenue: RevenueLine[]
  /** `through` is set when the period is longer than the 62 days the schedule count covers. */
  workload: { sessions: number; with_students: number; booked: number; open: number; held: number; unlimited: number; through: string | null }
  courses: { id: string; name: string }[]; locations: { id: string; name: string }[]; unplaced: boolean
}
export interface MoneyRow {
  line: MoneyLine; id: string; enrollment_id: string | null; plan_id: string | null; child_id: string; student: string; course: string
  currency: string; amount: number; refunded: number; fee: number | null; day: string; session_date: string | null; label: string | null; recorded: boolean
}
export interface EnrollmentRow { id: string; child_id: string; student: string; course: string; one_time: boolean }
export interface FigureRows { enrollment: EnrollmentRow; workload: InstructorSession; outstanding: MoneyRow; revenue: MoneyRow }

/** `location` is a saved location id, or "none" for courses without one. */
export interface OwnerFilters { from: string; through: string; location?: string; courseId?: string }
const args = (filters: OwnerFilters) => ({ p_from: filters.from, p_through: filters.through, p_location: filters.location || null, p_class_id: filters.courseId || null })
export const fetchOwnerMetrics = (filters: OwnerFilters) => call<OwnerMetrics>('get_owner_metrics', args(filters))
export const fetchOwnerRows = <F extends OwnerFigure>(figure: F, filters: OwnerFilters) =>
  call<{ total: number; rows: FigureRows[F][] }>('get_owner_metric_rows', { p_figure: figure, ...args(filters) })
