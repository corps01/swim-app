import type { Audience } from '../../lib/api/messageAudiences'

export type AudienceKind = 'families' | 'courses' | 'session' | 'location' | 'selected'
/** Everything chosen so far, so switching the kind and back keeps the choice. */
export interface AudienceChoice { kind: AudienceKind; courses: string[]; families: string[]; location: string; course: string; session: string }

export function choiceFrom(audience?: Audience): AudienceChoice {
  const choice: AudienceChoice = { kind: 'families', courses: [], families: [], location: '', course: '', session: '' }
  switch (audience?.kind) {
    case 'course': return { ...choice, kind: 'courses', courses: [audience.course_id] }
    case 'courses': return { ...choice, kind: 'courses', courses: audience.course_ids }
    case 'selected': return { ...choice, kind: 'selected', families: audience.family_ids }
    case 'location': return { ...choice, kind: 'location', location: audience.location_id }
    case 'session': return { ...choice, kind: 'session', course: audience.course_id, session: `${audience.date} ${audience.start}` }
    default: return choice
  }
}
/** Null until the choice is complete. */
export function audienceFrom(choice: AudienceChoice): Audience | null {
  const [date, start] = choice.session.split(' ')
  switch (choice.kind) {
    case 'courses': return choice.courses.length ? { kind: 'courses', course_ids: choice.courses } : null
    case 'selected': return choice.families.length ? { kind: 'selected', family_ids: choice.families } : null
    case 'location': return choice.location ? { kind: 'location', location_id: choice.location } : null
    case 'session': return choice.course && date && start ? { kind: 'session', course_id: choice.course, date, start } : null
    default: return { kind: 'families' }
  }
}
