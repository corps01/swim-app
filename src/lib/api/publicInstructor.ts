import { getSupabaseClient } from '../supabase'
import { formatAppError } from '../errors'
import { fetchPublicInstructorOfferings, type PublicFacility, type PublicOffering, type PublicOfferingSlot } from './bookingRequests'

export interface PublicCourse {
  id: string
  name: string
  description: string
  location: string | null
  timezone: string
  price: number | null
  currency: string
  payment_terms: string | null
  slot_minutes: number | null
  waitlist_enabled?: boolean
  full: boolean
  schedule: Array<{ day: number; start: string; end: string; from: string; until: string | null }>
  slots: Array<{ start: string; days: number[] }>
  courseType?: string | null
  format?: PublicOffering['format']
  level?: string | null
  durationMinutes?: number | null
  rate?: number | null
  facilityId?: string | null
  openSlots?: PublicOfferingSlot[]
  opensAt?: string | null
  closesAt?: string | null
}

export interface PublicInstructor {
  instructor_id: string
  name: string
  business_name?: string | null
  headline: string
  bio: string
  courses: PublicCourse[]
  facilities: PublicFacility[]
}

export interface PublicPageSettings {
  headline: string
  bio: string
  published: boolean
  courses: Array<{ courseId: string; description: string }>
}

export async function fetchPublicInstructor(instructorId: string): Promise<PublicInstructor | null> {
  const { data, error } = await getSupabaseClient().rpc('get_public_instructor_page', { p_instructor_id: instructorId })
  if (error) throw new Error(formatAppError(error))
  if (!data) return null
  const offerings = await fetchPublicInstructorOfferings(instructorId)
  const offeringById = new Map((offerings?.courses ?? []).map((course) => [course.id, course]))
  const courses: PublicCourse[] = data.courses ?? []
  return {
    ...data,
    facilities: offerings?.facilities ?? [],
    courses: courses.filter((course) => offeringById.has(course.id)).map(
      (course) => {
        const offering = offeringById.get(course.id)
        return {
          ...course,
          courseType: offering?.course_type ?? null,
          format: offering?.format,
          level: offering?.level ?? null,
          durationMinutes: offering?.duration_minutes ?? course.slot_minutes,
          rate: offering?.rate ?? course.price,
          facilityId: offering?.facility_id ?? null,
          openSlots: offering?.slots ?? [],
          opensAt: offering?.booking_opens_at ?? null,
          closesAt: offering?.booking_closes_at ?? null,
        }
      },
    ),
  }
}

export async function fetchPublicPageSettings(instructorId: string): Promise<PublicPageSettings> {
  const client = getSupabaseClient()
  const [page, courses] = await Promise.all([
    client.from('instructor_public_pages').select('headline,bio,published').eq('instructor_id', instructorId).maybeSingle(),
    client.from('public_course_listings').select('class_id,description'),
  ])
  if (page.error || courses.error) throw new Error(formatAppError(page.error || courses.error))
  return {
    headline: '', bio: '', published: false,
    ...page.data,
    courses: (courses.data ?? []).map(row => ({ courseId: row.class_id, description: row.description })),
  }
}

export async function savePublicPageSettings(settings: PublicPageSettings): Promise<void> {
  const { error } = await getSupabaseClient().rpc('save_instructor_public_page', {
    p_headline: settings.headline,
    p_bio: settings.bio,
    p_published: settings.published,
    p_courses: settings.courses.map(({ courseId, description }) => ({ class_id: courseId, description })),
  })
  if (error) throw new Error(formatAppError(error))
}
