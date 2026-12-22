import { parseSlotInterval, type NewCourseScheduleInput } from '../../lib/courseSchedule'
import type { CourseScheduleFormValues } from './CourseScheduleFormFields'

export function scheduleFormValuesFromInput(
  schedule: NewCourseScheduleInput,
  location: string,
  timezone: string,
): CourseScheduleFormValues {
  return {
    timezone,
    location,
    laneDetail: schedule.locationDetail ?? '',
    daysOfWeek: schedule.daysOfWeek,
    capacityByDay: schedule.capacityByDay,
    startTime: schedule.startTime,
    endTime: schedule.endTime,
    seasonStart: schedule.seasonStart ?? '',
    seasonEnd: schedule.seasonEnd ?? '',
    slotIntervalMinutes: schedule.slotIntervalMinutes ?? null,
  }
}

export function scheduleInputFromFormValues(values: CourseScheduleFormValues): NewCourseScheduleInput {
  return {
    daysOfWeek: values.daysOfWeek,
    capacityByDay: values.capacityByDay,
    startTime: values.startTime,
    endTime: values.endTime,
    locationDetail: values.laneDetail || null,
    seasonStart: values.seasonStart || null,
    seasonEnd: values.seasonEnd || null,
    slotIntervalMinutes: parseSlotInterval(values.slotIntervalMinutes),
  }
}
