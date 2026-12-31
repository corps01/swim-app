import { useStudentWords } from '../../contexts/useStudentWords'
import { CheckboxField } from '../../components/ui/CheckboxField'
import { TextArea } from '../../components/ui/TextArea'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { useEffect, useState, type FormEvent } from 'react'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { AlertMessage, Button, Input, StatusBadge } from '../../components/ui'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { fetchInstructorCourses, type InstructorCourse } from '../../lib/api/courses'
import { fetchPublicPageSettings, savePublicPageSettings, type PublicPageSettings } from '../../lib/api/publicInstructor'
import { INSTRUCTOR_OPENINGS_PATH, BUSINESS_SETTINGS_PATH, instructorCourseDetailPath, publicInstructorPath } from '../../lib/appNavigation'
import { publicAppOrigin } from '../../lib/env'
import { DiscardChangesPrompt } from '../../components/instructor/DiscardChangesPrompt'
import { useUnsavedWarning } from '../../components/instructor/useUnsavedWarning'
import { formatAppError } from '../../lib/errors'

export function InstructorPublicPageSettings() {
  const words = useStudentWords()
  const { user } = useAuth()
  const { navigate, goBack } = useAppPath()
  const [settings, setSettings] = useState<PublicPageSettings | null>(null)
  const [courses, setCourses] = useState<InstructorCourse[]>([])
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [published, setPublished] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [baseline, setBaseline] = useState('')
  const [leave, setLeave] = useState<{ proceed: () => void }>()
  const dirty = settings !== null && JSON.stringify(settings) !== baseline
  useUnsavedWarning(dirty)
  const guard = (proceed: () => void) => { if (dirty) setLeave({ proceed }); else proceed() }
  const hidden = courses.filter(course => !course.is_public && settings?.courses.some(row => row.courseId === course.id))
  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    void Promise.all([fetchPublicPageSettings(user.id), fetchInstructorCourses(user.id)])
      .then(([page, rows]) => {
        if (cancelled) return
        setSettings(page)
        setBaseline(JSON.stringify(page))
        setPublished(page.published)
        setCourses(rows)
      }).catch(err => { if (!cancelled) setError(formatAppError(err)) })
    return () => { cancelled = true }
  }, [user?.id, attempt])

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!settings || saving) return
    setSaving(true)
    setError(null)
    setNotice('')
    try {
      await savePublicPageSettings(settings)
      setPublished(settings.published)
      setBaseline(JSON.stringify(settings))
      setLeave(undefined)
      setNotice(!settings.published ? 'Saved. Your page is private.'
        : hidden.length ? `Your page is live, but families can’t see ${hidden.length === 1 ? hidden[0].name : `${hidden.length} of its courses`} yet. Open the course below and turn on Public booking.`
          : 'Your public page is live. Share the link below.')
    } catch (err) { setError(formatAppError(err)) }
    finally { setSaving(false) }
  }

  const path = publicInstructorPath(user?.id ?? '')
  const link = `${publicAppOrigin()}${path}`
  const localLink = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(link)
  async function copyLink() {
    try { await navigator.clipboard.writeText(link); setNotice('Public page link copied.') }
    catch { setNotice('Select and copy the link below.') }
  }

  return (
    <InstructorShell
      activeTab="account"
      onNavigate={navigate}
      instructorName={user?.fullName ?? 'Instructor'}
      screenTitle="Public instructor page"
      onBack={() => guard(() => goBack(BUSINESS_SETTINGS_PATH))}
      confirmNavigation={guard}
    >
      <div className="flex flex-col gap-4 px-margin-screen pb-10 pt-5">
        {leave && <DiscardChangesPrompt description="Your public page changes have not been saved." onKeep={() => setLeave(undefined)} onDiscard={leave.proceed} />}
        <div className="flat-section">
          <StatusBadge tone={published ? 'positive' : 'neutral'}>{published ? 'Published' : 'Private'}</StatusBadge>
          <p className="mt-2 text-sm text-slate-600">Let families explore your sessions before creating an account. Choose the courses and details you want to share.</p>
        </div>
        <Button variant="secondary" onClick={() => guard(() => navigate(INSTRUCTOR_OPENINGS_PATH))}>Share waitlist and review openings</Button>
        {error && <AlertMessage>{error}</AlertMessage>}
        {!settings && !error && <SkeletonRows count={3} label="Loading your page settings…" />}
        {!settings && error && <Button onClick={() => { setError(null); setAttempt(attempt + 1) }}>Try again</Button>}
        {notice && <p role="status" className="text-sm text-sky-800">{notice}</p>}
        {settings && <form onSubmit={save} onChange={() => setNotice('')}>
          <fieldset disabled={saving} className="flex min-w-0 flex-col gap-4">
            <section className="flat-section flex flex-col gap-4">
              <h2 className="text-lg font-bold">Instructor profile</h2>
              <p className="text-sm text-slate-600">Your name appears as {user?.fullName}.</p>
              <Input label="Headline" value={settings.headline} maxLength={120} placeholder={`Courses for confident, happy ${words.many}`}
                onChange={event => setSettings({ ...settings, headline: event.target.value })} />
              <TextArea label="About you" rows={5} maxLength={3000} value={settings.bio}
                  placeholder="Tell families about your experience, teaching approach and the ages you teach."
                  onChange={event => setSettings({ ...settings, bio: event.target.value })} />
            </section>
            <section className="flat-section flex flex-col gap-4">
              <h2 className="text-lg font-bold">Courses to show</h2>
              <p className="text-sm text-slate-600">Families see the location, price, schedule and enrollment link.</p>
              {!courses.length && <p className="text-sm text-slate-600">Create a course from the Courses tab, then return here to include it.</p>}
              <div className="flat-list">{courses.map(course => {
                const selected = settings.courses.find(row => row.courseId === course.id)
                return <div key={course.id}>
                  <CheckboxField className="flex min-h-11 items-center gap-3 font-semibold" checked={!!selected} onChange={checked => setSettings({ ...settings,
                      courses: checked ? [...settings.courses, { courseId: course.id, description: '' }]
                        : settings.courses.filter(row => row.courseId !== course.id),
                    })}>{course.name}</CheckboxField>
                  {hidden.includes(course) && <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
                    <span>Hidden until you turn on Public booking.</span>
                    <Button size="sm" variant="secondary" aria-label={`Open ${course.name}`} onClick={() => guard(() => navigate(instructorCourseDetailPath(course.id, { from: 'courses' })))}>Open course</Button>
                  </div>}
                  {selected && <TextArea label="Course details" className="mt-2" rows={3} maxLength={3000} value={selected.description}
                      placeholder="Ages, skill level, session goals and what to bring."
                      onChange={event => setSettings({ ...settings, courses: settings.courses.map(row => row.courseId === course.id
                        ? { ...row, description: event.target.value } : row) })} />}
                </div>
              })}</div>
            </section>
            <CheckboxField className="flex min-h-11 items-center gap-3 text-sm font-semibold"
              checked={settings.published} onChange={published => setSettings({ ...settings, published })}>
              Make my page publicly accessible
            </CheckboxField>
            <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save public page'}</Button>
          </fieldset>
        </form>}
        {published && <section className="flat-section flex flex-col gap-3">
          <h2 className="text-lg font-bold">Share with families</h2>
          {localLink && <p className="text-sm text-amber-800">This is a local preview address. A public website address is needed before families can open it on another device.</p>}
          <Input readOnly label="Public page link" value={link} onFocus={event => event.target.select()} />
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" className="rounded-lg" onClick={copyLink}>Copy link</Button>
            <a href={path} className="flex min-h-11 items-center justify-center rounded-lg border border-slate-200 text-sm font-semibold text-sky-800">View page</a>
          </div>
        </section>}
      </div>
    </InstructorShell>
  )
}
