import { getSupabaseClient } from '../supabase'
import { formatAppError } from '../errors'

export interface PublicCourse {
  id: string
  name: string
  description: string
  class_code: string
  location: string | null
  timezone: string
  price: number | null
  currency: string
  payment_terms: string | null
  slot_minutes: number | null
  full: boolean
  schedule: Array<{ day: number; start: string; end: string; from: string; until: string | null }>
  slots: Array<{ start: string; days: number[] }>
}

export interface PublicInstructor {
  instructor_id: string
  name: string
  headline: string
  bio: string
  courses: PublicCourse[]
}

export interface PublicPageSettings {
  headline: string
  bio: string
  published: boolean
  courses: Array<{ class_id: string; description: string }>
}

export async function fetchPublicInstructor(instructorId: string): Promise<PublicInstructor | null> {
  const { data, error } = await getSupabaseClient().rpc('get_public_instructor_page', { p_instructor_id: instructorId })
  if (error) throw new Error(formatAppError(error))
  return data
}

export async function fetchPublicPageSettings(instructorId: string): Promise<PublicPageSettings> {
  const client = getSupabaseClient()
  const [page, courses] = await Promise.all([
    client.from('instructor_public_pages').select('headline,bio,published').eq('instructor_id', instructorId).maybeSingle(),
    client.from('public_course_listings').select('class_id,description'),
  ])
  if (page.error || courses.error) throw new Error(formatAppError(page.error || courses.error))
  return { headline: '', bio: '', published: false, ...page.data, courses: courses.data || [] }
}

export async function savePublicPageSettings(settings: PublicPageSettings): Promise<void> {
  const { error } = await getSupabaseClient().rpc('save_instructor_public_page', {
    p_headline: settings.headline, p_bio: settings.bio, p_published: settings.published, p_courses: settings.courses,
  })
  if (error) throw new Error(formatAppError(error))
}
