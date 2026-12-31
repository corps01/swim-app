import type { BudsDailyEntry, BudsSessionAttendance, BudsReportPayload, BudsReportPeriod } from '../../types/budsReport'
import {
  budsEntryFromAnswers,
  budsPeriodLabel,
  budsReportRange,
  buildBudsBankOrderIndex,
  parseAnswerSnapshots,
} from '../budsReportEntries'
import { throwIfSupabaseError } from '../errors'
import { ISR_BUDS_CATEGORY } from '../formQuestions'
import { getSupabaseClient } from '../supabase'

export interface BudsReportRequest {
  childId: string
  period: BudsReportPeriod
  /** Any YYYY-MM-DD inside the day, week, or month to export. */
  anchorDate: string
}

/** Loads a child's daily BUDS check-ins and attendance for one report period. */
export async function fetchBudsReportPayload({ childId, period, anchorDate }: BudsReportRequest): Promise<BudsReportPayload> {
  const supabase = getSupabaseClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  throwIfSupabaseError(authError)
  if (!user) throw new Error('You must be signed in.')

  const range = budsReportRange(period, anchorDate)

  const [childResult, profileResult, bankResult, submissionsResult, attendanceResult] = await Promise.all([
    supabase.from('children').select('first_name, last_name').eq('id', childId).maybeSingle(),
    supabase.from('profiles').select('full_name, role').eq('id', user.id).maybeSingle(),
    supabase.from('question_bank').select('question_text, bank_order').eq('category', ISR_BUDS_CATEGORY),
    supabase
      .from('form_submissions')
      .select('session_date, signed_at, answers_json')
      .eq('child_id', childId)
      .not('session_date', 'is', null)
      .gte('session_date', range.start)
      .lte('session_date', range.fetchEnd)
      .order('signed_at', { ascending: true }),
    supabase
      .from('attendance_logs')
      .select('session_date, mark')
      .eq('child_id', childId)
      .gte('session_date', range.start)
      .lte('session_date', range.end),
  ])
  throwIfSupabaseError(childResult.error)
  throwIfSupabaseError(bankResult.error)
  throwIfSupabaseError(submissionsResult.error)
  if (!childResult.data) throw new Error('This person is not on your roster.')

  const childName = `${childResult.data.first_name ?? ''} ${childResult.data.last_name ?? ''}`.trim() || 'Unknown name'
  const instructorName =
    profileResult.data?.role === 'instructor' ? profileResult.data.full_name?.trim() || undefined : undefined

  const bankIndex = buildBudsBankOrderIndex(bankResult.data ?? [])
  const entriesByDate = new Map<string, BudsDailyEntry>()
  // Rows are oldest-first, so a later signature for the same day (another class) wins.
  for (const row of submissionsResult.data ?? []) {
    if (!row.session_date) continue
    const entry = budsEntryFromAnswers(
      row.session_date,
      parseAnswerSnapshots(row.answers_json),
      bankIndex,
      row.signed_at ?? undefined,
    )
    if (entry) entriesByDate.set(row.session_date, entry)
  }

  // attendance_logs is optional (docs/sql/11) and hidden from parents by RLS.
  const attendanceByDate = new Map<string, BudsSessionAttendance['mark']>()
  for (const row of attendanceResult.error ? [] : (attendanceResult.data ?? [])) {
    if (row.mark !== 'present' && row.mark !== 'absent') continue
    if (attendanceByDate.get(row.session_date) === 'present') continue
    attendanceByDate.set(row.session_date, row.mark)
  }

  return {
    childName,
    weekOf: budsPeriodLabel(period, range),
    instructorName,
    period,
    startDate: range.start,
    endDate: range.end,
    entries: [...entriesByDate.values()].sort((a, b) => a.date.localeCompare(b.date)),
    attendance: [...attendanceByDate.entries()]
      .map(([date, mark]) => ({ date, mark }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  }
}
