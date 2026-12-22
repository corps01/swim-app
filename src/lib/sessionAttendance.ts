export type AttendanceMark = 'unmarked' | 'present' | 'absent'

// Only use device storage when the attendance table is missing. Old, unscoped
// keys cannot be attributed to an account and must not be imported automatically.
function attendanceStorageKey(instructorId: string, courseId: string, dateKey: string) {
  return `attendance_v2_${instructorId}_${courseId}_${dateKey}`
}

export function getAttendanceMap(instructorId: string, courseId: string, dateKey: string): Record<string, AttendanceMark> {
  const raw = localStorage.getItem(attendanceStorageKey(instructorId, courseId, dateKey))
  if (!raw) return {}
  const parsed = JSON.parse(raw)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) ||
      Object.values(parsed).some(mark => mark !== 'present' && mark !== 'absent')) {
    throw new Error('Could not read attendance on this device.')
  }
  return parsed
}

export function saveDeviceAttendance(instructorId: string, courseId: string, dateKey: string, childId: string, mark: AttendanceMark) {
  const marks = getAttendanceMap(instructorId, courseId, dateKey)
  if (mark === 'unmarked') delete marks[childId]
  else marks[childId] = mark
  localStorage.setItem(attendanceStorageKey(instructorId, courseId, dateKey), JSON.stringify(marks))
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
