import { validatedUpload, rasterFile } from './validatedUpload'
import { formatAppError, throwIfSupabaseError } from '../errors'
import { getSupabaseClient } from '../supabase'
import {
  defaultBranding,
  DEFAULT_STUDENT_TERM_PLURAL,
  DEFAULT_STUDENT_TERM_SINGULAR,
  type InstructorBranding,
} from '../../types/branding'

export const INSTRUCTOR_BRANDING_BUCKET = 'instructor-branding'

type BrandingRow = {
  instructor_id: string
  business_name: string | null
  logo_path: string | null
  student_term_singular: string | null
  student_term_plural: string | null
}

function signedLogoUrl(path: string | null): Promise<string | null> {
  if (!path) return Promise.resolve(null)
  return getSupabaseClient().storage.from(INSTRUCTOR_BRANDING_BUCKET).createSignedUrl(path, 60 * 60)
    .then(({ data, error }) => {
      if (error) return null // A missing/unavailable logo falls back to the business name.
      return data?.signedUrl ?? null
    })
}

function mapBranding(row: BrandingRow | null, fallbackId: string, fallbackName: string): Promise<InstructorBranding> {
  const branding = defaultBranding(
    row?.instructor_id ?? fallbackId,
    row?.business_name?.trim() || fallbackName,
  )
  branding.logoPath = row?.logo_path ?? null
  branding.studentTermSingular = row?.student_term_singular?.trim() || DEFAULT_STUDENT_TERM_SINGULAR
  branding.studentTermPlural = row?.student_term_plural?.trim() || DEFAULT_STUDENT_TERM_PLURAL
  return signedLogoUrl(branding.logoPath).then((logoUrl) => ({ ...branding, logoUrl }))
}

export async function fetchInstructorBranding(instructorId: string, fallbackName = 'Deep Goal'): Promise<InstructorBranding> {
  const client = getSupabaseClient()
  const [brandingResult, profileResult] = await Promise.all([
    client
      .from('instructor_branding')
      .select('instructor_id, business_name, logo_path, student_term_singular, student_term_plural')
      .eq('instructor_id', instructorId)
      .maybeSingle(),
    client.from('profiles').select('full_name').eq('id', instructorId).maybeSingle(),
  ])
  throwIfSupabaseError(brandingResult.error)
  throwIfSupabaseError(profileResult.error)
  return mapBranding(
    (brandingResult.data as BrandingRow | null) ?? null,
    instructorId,
    profileResult.data?.full_name?.trim() || fallbackName,
  )
}

export async function fetchParentBranding(parentId: string): Promise<InstructorBranding> {
  const client = getSupabaseClient()
  const { data: parentLinks, error: parentError } = await client
    .from('parent_child_relationships')
    .select('child_id')
    .eq('parent_id', parentId)
  throwIfSupabaseError(parentError)
  const childIds = (parentLinks ?? []).map((row) => row.child_id)
  if (!childIds.length) return defaultBranding('', 'Deep Goal')

  const { data: instructorLinks, error: instructorError } = await client
    .from('child_instructor_relationships')
    .select('instructor_id, status')
    .in('child_id', childIds)
    .in('status', ['active', 'pending'])
    .order('created_at', { ascending: true })
    .limit(1)
  throwIfSupabaseError(instructorError)
  const instructorId = instructorLinks?.[0]?.instructor_id
  if (!instructorId) return defaultBranding('', 'Deep Goal')
  return fetchInstructorBranding(instructorId)
}

export async function fetchBrandingForCourse(courseId: string): Promise<InstructorBranding | null> {
  const { data, error } = await getSupabaseClient()
    .from('classes')
    .select('instructor_id')
    .eq('id', courseId)
    .maybeSingle()
  throwIfSupabaseError(error)
  if (!data?.instructor_id) return null
  return fetchInstructorBranding(data.instructor_id)
}

export interface SaveInstructorBrandingInput {
  instructorId: string
  businessName: string
  studentTermSingular: string
  studentTermPlural: string
  logoPath: string | null
}

export async function saveInstructorBranding(input: SaveInstructorBrandingInput): Promise<InstructorBranding> {
  const businessName = input.businessName.trim()
  const singular = input.studentTermSingular.trim().toLowerCase()
  const plural = input.studentTermPlural.trim().toLowerCase()
  if (!businessName) throw new Error('Enter a business name.')
  if (!singular || !plural) throw new Error('Enter both the singular and plural student terms.')
  if (businessName.length > 120 || singular.length > 40 || plural.length > 40) {
    throw new Error('Keep the business name under 120 characters and each student term under 40 characters.')
  }

  // A business named after the instructor is left blank, so a later name change reaches it.
  const { data: profile, error: profileError } = await getSupabaseClient().from('profiles').select('full_name').eq('id', input.instructorId).maybeSingle()
  throwIfSupabaseError(profileError)
  const { error } = await getSupabaseClient().from('instructor_branding').upsert({
    instructor_id: input.instructorId,
    business_name: businessName === profile?.full_name?.trim() ? '' : businessName,
    logo_path: input.logoPath,
    student_term_singular: singular,
    student_term_plural: plural,
  }, { onConflict: 'instructor_id' })
  throwIfSupabaseError(error)
  return fetchInstructorBranding(input.instructorId, businessName)
}

export async function uploadInstructorLogo(instructorId: string, file: File): Promise<InstructorBranding> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a PNG, JPG or WebP image for the logo.')
  }
  if (file.size > 2 * 1024 * 1024) throw new Error('Choose a logo smaller than 2 MB.')
  if (!file.size) throw new Error('Choose a nonempty logo file.')
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const valid = file.type === 'image/png' ? bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71 : file.type === 'image/jpeg' ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 : new TextDecoder().decode(bytes.slice(0,4)) === 'RIFF' && new TextDecoder().decode(bytes.slice(8,12)) === 'WEBP'
  if (!valid) throw new Error('The logo contents do not match its file type.')
  file = await rasterFile(file)
  const extension = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1] || 'png'
  const path = `${instructorId}/logo.${extension}`
  const { error: uploadError } = await validatedUpload(INSTRUCTOR_BRANDING_BUCKET, path, file)
  if (uploadError) throw new Error(formatAppError(uploadError))

  const { error } = await getSupabaseClient().from('instructor_branding').upsert({
    instructor_id: instructorId,
    logo_path: path,
  }, { onConflict: 'instructor_id' })
  throwIfSupabaseError(error)
  return fetchInstructorBranding(instructorId)
}
