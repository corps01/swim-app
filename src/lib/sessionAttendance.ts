export type AttendanceMark = 'unmarked' | 'present' | 'absent'

export function attendanceStorageKey(courseId: string, dateKey: string): string {
  return `attendance_${courseId}_${dateKey}`
}

function readStore(courseId: string, dateKey: string): Record<string, AttendanceMark> {
  try {
    const raw = localStorage.getItem(attendanceStorageKey(courseId, dateKey))
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, AttendanceMark>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function getAttendanceMap(courseId: string, dateKey: string): Record<string, AttendanceMark> {
  return readStore(courseId, dateKey)
}

export function getAttendanceMark(
  courseId: string,
  dateKey: string,
  childId: string,
): AttendanceMark {
  return readStore(courseId, dateKey)[childId] ?? 'unmarked'
}

export function replaceAttendanceMap(
  courseId: string,
  dateKey: string,
  marks: Record<string, AttendanceMark>,
): void {
  localStorage.setItem(attendanceStorageKey(courseId, dateKey), JSON.stringify(marks))
}

export function setAttendanceMark(
  courseId: string,
  dateKey: string,
  childId: string,
  mark: AttendanceMark,
): Record<string, AttendanceMark> {
  const next = { ...readStore(courseId, dateKey), [childId]: mark }
  localStorage.setItem(attendanceStorageKey(courseId, dateKey), JSON.stringify(next))
  return next
}

export function cycleAttendanceMark(current: AttendanceMark): AttendanceMark {
  if (current === 'unmarked') return 'present'
  if (current === 'present') return 'absent'
  return 'unmarked'
}

export function countAttendance(marks: Record<string, AttendanceMark>, rosterSize: number) {
  let present = 0
  let absent = 0
  for (const mark of Object.values(marks)) {
    if (mark === 'present') present += 1
    if (mark === 'absent') absent += 1
  }
  const unmarked = Math.max(0, rosterSize - present - absent)
  return { present, absent, unmarked }
}
