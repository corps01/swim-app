import { formatAppError, throwIfSupabaseError } from '../errors'
import { getSupabaseClient } from '../supabase'
import {
  buildClassSlots,
  normalizeClock,
  parseSlotInterval,
  toPostgresTime,
  type ClassTimeSlot,
  type LessonSlotAssignment,
  type SlotIntervalMinutes,
} from '../classSchedule'

export interface ClassSlotSwimmer {
  childId: string
  firstName: string
  lastName: string
  enrollmentStatus: 'active' | 'pending' | 'inactive'
  assignments: LessonSlotAssignment[]
}

export interface ClassSlotBoard {
  classId: string
  className: string
  location: string | null
  scheduleDetails: string | null
  blockStart: string
  blockEnd: string
  daysOfWeek: number[]
  slotIntervalMinutes: SlotIntervalMinutes | null
  slots: ClassTimeSlot[]
  swimmers: ClassSlotSwimmer[]
}

function parseStatus(value: unknown): ClassSlotSwimmer['enrollmentStatus'] {
  return value === 'pending' || value === 'inactive' || value === 'active' ? value : 'active'
}

export function parseLessonAssignments(rows: unknown): LessonSlotAssignment[] {
  if (!Array.isArray(rows)) return []
  const assignments: LessonSlotAssignment[] = []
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
  classIds: string[],
  childIds?: string[],
): Promise<Map<string, LessonSlotAssignment[]>> {
  const result = new Map<string, LessonSlotAssignment[]>()
  if (classIds.length === 0) return result
  const supabase = getSupabaseClient()
  let query = supabase
    .from('class_slot_assignments')
    .select('class_id, child_id, day_of_week, slot_start_time')
    .in('class_id', classIds)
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
    const parsed = parseLessonAssignments([record])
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
  assignments: LessonSlotAssignment[] | undefined,
  dayOfWeek: number,
): LessonSlotAssignment | null {
  return assignments?.find((row) => row.dayOfWeek === dayOfWeek) ?? null
}

export async function fetchClassSlotBoard(classId: string): Promise<ClassSlotBoard | null> {
  const supabase = getSupabaseClient()
  const { data: classRow, error: classError } = await supabase
    .from('classes')
    .select('id, name, location, schedule_details, slot_interval_minutes')
    .eq('id', classId)
    .maybeSingle()
  throwIfSupabaseError(classError)
  if (!classRow) return null

  const { data: rules, error: rulesError } = await supabase
    .from('class_schedule_rules')
    .select('day_of_week, start_time, end_time')
    .eq('class_id', classId)
    .order('day_of_week')
  throwIfSupabaseError(rulesError)
  const first = rules?.[0]
  const daysOfWeek = [...new Set((rules ?? []).map((row) => row.day_of_week))].sort((a, b) => a - b)
  if (!first || typeof first.start_time !== 'string' || typeof first.end_time !== 'string') {
    return {
      classId: classRow.id,
      className: classRow.name,
      location: classRow.location,
      scheduleDetails: classRow.schedule_details,
      blockStart: '16:00',
      blockEnd: '16:45',
      daysOfWeek,
      slotIntervalMinutes: parseSlotInterval(classRow.slot_interval_minutes),
      slots: [],
      swimmers: [],
    }
  }

  const blockStart = normalizeClock(first.start_time) ?? '16:00'
  const blockEnd = normalizeClock(first.end_time) ?? '16:45'
  const slotIntervalMinutes = parseSlotInterval(classRow.slot_interval_minutes)

  const { data: links, error: linksError } = await supabase
    .from('child_instructor_relationships')
    .select('child_id, status')
    .eq('class_id', classId)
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

  const assignmentsByChild = await fetchSlotAssignments([classId], childIds)

  const swimmers: ClassSlotSwimmer[] = (links ?? []).flatMap((link) => {
    const child = childrenById.get(link.child_id)
    if (!child) return []
    return [
      {
        childId: link.child_id,
        firstName: child.firstName,
        lastName: child.lastName,
        enrollmentStatus: parseStatus(link.status),
        assignments: assignmentsByChild.get(`${link.child_id}:${classId}`) ?? [],
      },
    ]
  })

  swimmers.sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`))

  return {
    classId: classRow.id,
    className: classRow.name,
    location: classRow.location,
    scheduleDetails: classRow.schedule_details,
    blockStart,
    blockEnd,
    daysOfWeek,
    slotIntervalMinutes,
    slots: buildClassSlots(blockStart, blockEnd, slotIntervalMinutes),
    swimmers,
  }
}

export async function assignClassSlot(
  classId: string,
  childId: string,
  dayOfWeek: number,
  slotStartTime: string | null,
): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase.rpc('assign_class_slot', {
    p_class_id: classId,
    p_child_id: childId,
    p_day_of_week: dayOfWeek,
    p_slot_start: slotStartTime ? toPostgresTime(slotStartTime) : null,
  })
  if (error) throw new Error(formatAppError(error))
}

/** Open weekdays for a slot (by class code). Null when the code is unknown. */
export async function fetchSlotOpenDays(classCode: string, slotStart: string): Promise<number[] | null> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('class_slot_open_days', {
    p_class_code: classCode,
    p_slot_start: toPostgresTime(slotStart),
  })
  if (error) throw new Error(formatAppError(error))
  if (data == null) return null
  return Array.isArray(data) ? data.filter((day): day is number => typeof day === 'number') : []
}

/** Parent side: places an enrolled swimmer in this slot on every open weekday. Returns the weekdays taken. */
export async function claimClassSlot(input: { classCode: string; childId: string; slotStart: string }): Promise<number[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('claim_class_slot', {
    p_class_code: input.classCode,
    p_child_id: input.childId,
    p_slot_start: toPostgresTime(input.slotStart),
  })
  if (error) throw new Error(formatAppError(error))
  return Array.isArray(data) ? data.filter((day): day is number => typeof day === 'number') : []
}

export function swimmerForCell(
  swimmers: ClassSlotSwimmer[],
  dayOfWeek: number,
  slotStart: string,
): ClassSlotSwimmer | null {
  const start = normalizeClock(slotStart)
  return (
    swimmers.find((row) =>
      row.assignments.some((assignment) => assignment.dayOfWeek === dayOfWeek && assignment.slotStartTime === start),
    ) ?? null
  )
}

export function unassignedSwimmers(swimmers: ClassSlotSwimmer[]): ClassSlotSwimmer[] {
  return swimmers.filter((row) => row.assignments.length === 0)
}
