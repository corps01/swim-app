/** The location or Course type just saved on a setup page, for the course form it returns to with Back. */
let pick: { selectedLocationId?: string; selectedCourseTypeId?: string } = {}

export function setCoursePick(next: typeof pick) { pick = next }
export function coursePick() { return pick }
