import { formatAppError, throwIfSupabaseError } from '../errors'
import { getSupabaseClient } from '../supabase'
import {
  buildCourseSlots,
  normalizeClock,
  parseSlotInterval,
  toPostgresTime,
  type CourseTimeSlot,
  type SessionSlotAssignment,
  type SlotIntervalMinutes,
} from '../courseSchedule'

export interface CourseSlotSwimmer {
  childId: string
  firstName: string
  lastName: string
  /** Optional prepared profile URL; current slot responses do not include photos. */
  avatarUrl?: string | null
  enrollmentStatus: 'active' | 'pending' | 'inactive'
  assignments: SessionSlotAssignment[]
}

export interface CourseSlotBoard {
  courseId: string
  courseName: string
  location: string | null
  scheduleDetails: string | null
  blockStart: string
  blockEnd: string
  daysOfWeek: number[]
  capacityByDay: Record<number, number>
  slotIntervalMinutes: SlotIntervalMinutes | null
  slotsByDay: Record<number, CourseTimeSlot[]>
  slots: CourseTimeSlot[]
  swimmers: CourseSlotSwimmer[]
}

function parseStatus(value: unknown): CourseSlotSwimmer['enrollmentStatus'] {
  return value === 'pending' || value === 'inactive' || value === 'active' ? value : 'active'
}

export function parseSessionAssignments(rows: unknown): SessionSlotAssignment[] {
  if (!Array.isArray(rows)) return []
  const assignments: SessionSlotAssignment[] = []
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const record = row as Record<string, unknown>
    const day = typeof record.day_of_week === 'number' ? record.day_of_week : Number(record.day_of_week)
    const start = normalizeClock(
      typeof record.slot_start_time === 'string' ? record.slot_start_time : null,
    )
    if (!Number.isInteger(day) || day < 1 || day > 7 || !start) continue
    assignments.push({ dayOfWeek: day, slotStartTime: start })
  }
  return assignments.sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.slotStartTime.localeCompare(b.slotStartTime))
}

export async function fetchSlotAssignments(
  courseIds: string[],
  childIds?: string[],
): Promise<Map<string, SessionSlotAssignment[]>> {
  const result = new Map<string, SessionSlotAssignment[]>()
  if (courseIds.length === 0) return result
  const supabase = getSupabaseClient()
  let query = supabase
    .from('class_slot_assignments')
    .select('class_id, child_id, day_of_week, slot_start_time')
    .in('class_id', courseIds)
  if (childIds?.length) query = query.in('child_id', childIds)
  const { data, error } = await query
  if (error) {
    const message = String(error.message ?? '').toLowerCase()
    if (message.includes('class_slot_assignments')) return result
    throwIfSupabaseError(error)
  }
  for (const row of data ?? []) {
    const record = row as Record<string, unknown>
    if (typeof record.class_id !== 'string' || typeof record.child_id !== 'string') continue
    const parsed = parseSessionAssignments([record])
    if (!parsed[0]) continue
    const key = `${record.child_id}:${record.class_id}`
    const bucket = result.get(key) ?? []
    bucket.push(parsed[0])
    result.set(key, bucket)
  }
  for (const [key, list] of result) {
    result.set(
      key,
      list.sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.slotStartTime.localeCompare(b.slotStartTime)),
    )
  }
  return result
}

export function assignmentForWeekday(
  assignments: SessionSlotAssignment[] | undefined,
  dayOfWeek: number,
): SessionSlotAssignment | null {
  return assignments?.find((row) => row.dayOfWeek === dayOfWeek) ?? null
}

export async function fetchCourseSlotBoard(courseId: string): Promise<CourseSlotBoard | null> {
  const supabase = getSupabaseClient()
  const { data: courseRow, error: courseError } = await supabase
    .from('classes')
    .select('id, name, location, schedule_details, slot_interval_minutes')
    .eq('id', courseId)
    .maybeSingle()
  throwIfSupabaseError(courseError)
  if (!courseRow) return null

  const { data: rules, error: rulesError } = await supabase
    .from('class_schedule_rules')
    .select('day_of_week, start_time, end_time, max_students')
    .eq('class_id', courseId)
    .order('day_of_week')
  throwIfSupabaseError(rulesError)
  const first = rules?.[0]
  const daysOfWeek = [...new Set((rules ?? []).map((row) => row.day_of_week))].sort((a, b) => a - b)
  if (!first || typeof first.start_time !== 'string' || typeof first.end_time !== 'string') {
    return {
      courseId: courseRow.id,
      courseName: courseRow.name,
      location: courseRow.location,
      scheduleDetails: courseRow.schedule_details,
      blockStart: '16:00',
      blockEnd: '16:45',
      daysOfWeek,
      capacityByDay: {},
      slotIntervalMinutes: parseSlotInterval(courseRow.slot_interval_minutes),
      slotsByDay: {},
      slots: [],
      swimmers: [],
    }
  }

  const blockStart = normalizeClock(first.start_time) ?? '16:00'
  const blockEnd = normalizeClock(first.end_time) ?? '16:45'
  const slotIntervalMinutes = parseSlotInterval(courseRow.slot_interval_minutes)

  const { data: links, error: linksError } = await supabase
    .from('child_instructor_relationships')
    .select('child_id, status')
    .eq('class_id', courseId)
    .eq('dated_only', false)
    .in('status', ['active', 'pending'])
  throwIfSupabaseError(linksError)

  const childIds = (links ?? []).map((row) => row.child_id)
  const childrenById = new Map<string, { firstName: string; lastName: string }>()
  if (childIds.length > 0) {
    const { data: children, error: childrenError } = await supabase
      .from('children')
      .select('id, first_name, last_name')
      .in('id', childIds)
    throwIfSupabaseError(childrenError)
    for (const child of children ?? []) {
      childrenById.set(child.id, { firstName: child.first_name, lastName: child.last_name ?? '' })
    }
  }

  const assignmentsByChild = await fetchSlotAssignments([courseId], childIds)

  const swimmers: CourseSlotSwimmer[] = (links ?? []).flatMap((link) => {
    const child = childrenById.get(link.child_id)
    if (!child) return []
    return [
      {
        childId: link.child_id,
        firstName: child.firstName,
        lastName: child.lastName,
        enrollmentStatus: parseStatus(link.status),
        assignments: assignmentsByChild.get(`${link.child_id}:${courseId}`) ?? [],
      },
    ]
  })

  swimmers.sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`))

  const slotsByDay: Record<number, CourseTimeSlot[]> = Object.fromEntries((rules ?? []).map(rule => [rule.day_of_week, buildCourseSlots(rule.start_time, rule.end_time, slotIntervalMinutes)]))
  const slots = [...new Map(Object.values(slotsByDay).flat().map(slot => [slot.start, slot])).values()].sort((a, b) => a.start.localeCompare(b.start))
  return {
    courseId: courseRow.id,
    courseName: courseRow.name,
    location: courseRow.location,
    scheduleDetails: courseRow.schedule_details,
    blockStart,
    blockEnd,
    daysOfWeek,
    capacityByDay: Object.fromEntries((rules ?? []).map(r => [r.day_of_week,r.max_students ?? 1])),
    slotIntervalMinutes,
    slotsByDay,
    slots,
    swimmers,
  }
}

export async function assignCourseSlot(
  courseId: string,
  childId: string,
  dayOfWeek: number,
  slotStartTime: string | null,
): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase.rpc('assign_class_slot', {
    p_class_id: courseId,
    p_child_id: childId,
    p_day_of_week: dayOfWeek,
    p_slot_start: slotStartTime ? toPostgresTime(slotStartTime) : null,
  })
  if (error) throw new Error(formatAppError(error))
}

/** Open weekdays for a slot (by course code). Null when the code is unknown. */
export async function fetchSlotOpenDays(courseCode: string, slotStart: string): Promise<number[] | null> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('class_slot_open_days', {
    p_class_code: courseCode,
    p_slot_start: toPostgresTime(slotStart),
  })
  if (error) throw new Error(formatAppError(error))
  if (data == null) return null
  return Array.isArray(data) ? data.filter((day): day is number => typeof day === 'number') : []
}

/** Parent side: places an enrolled swimmer in this slot on every open weekday. Returns the weekdays taken. */
export async function claimCourseSlot(input: { courseCode: string; childId: string; slotStart: string }): Promise<number[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('claim_class_slot', {
    p_class_code: input.courseCode,
    p_child_id: input.childId,
    p_slot_start: toPostgresTime(input.slotStart),
  })
  if (error) throw new Error(formatAppError(error))
  return Array.isArray(data) ? data.filter((day): day is number => typeof day === 'number') : []
}

export function swimmerForCell(
  swimmers: CourseSlotSwimmer[],
  dayOfWeek: number,
  slotStart: string,
): CourseSlotSwimmer | null {
  const start = normalizeClock(slotStart)
  return (
    swimmers.find((row) =>
      row.assignments.some((assignment) => assignment.dayOfWeek === dayOfWeek && assignment.slotStartTime === start),
    ) ?? null
  )
}

export function unassignedSwimmers(swimmers: CourseSlotSwimmer[]): CourseSlotSwimmer[] {
  return swimmers.filter((row) => row.assignments.length === 0)
}

export type SlotAvailability = { day: number; start: string; duration: number; capacity: number; remaining: number }
export async function fetchSlotAvailability(courseCode: string): Promise<SlotAvailability[]> {
 const { data,error } = await getSupabaseClient().rpc('class_slot_availability',{p_class_code:courseCode})
 if(error) throw new Error(formatAppError(error))
 return (data ?? []).map((s: SlotAvailability) => ({...s,start:s.start.slice(0,5)}))
}
