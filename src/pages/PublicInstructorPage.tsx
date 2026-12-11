import { useEffect, useState, type MouseEvent } from 'react'
import { ParentShell } from '../components/navigation/ParentShell'
import { InstructorShell } from '../components/navigation/InstructorShell'
import { AlertMessage, Button, MaterialIcon, ProfileAvatar } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useAppPath } from '../hooks/useAppPath'
import { fetchPublicInstructor, type PublicInstructor } from '../lib/api/publicInstructor'
import { INSTRUCTOR_PUBLIC_PAGE_PATH, parentEnrollPath, PARENT_COURSES_PATH } from '../lib/appNavigation'
import { formatTime12h, formatTimeRange12h, weekdayListLabel, weekdayLong } from '../lib/courseSchedule'
import { formatDateOnlyForDisplay } from '../lib/dateOnly'
import { env } from '../lib/env'
import { formatAppError } from '../lib/errors'
import { accentForCourse } from '../lib/courseAccent'
import { CompactCourseHeader } from '../components/home/CompactCourseHeader'
import { SkeletonCards } from '../components/ui/LoadingSkeleton'

const primaryLink = 'flex min-h-11 items-center justify-center gap-2 rounded-lg bg-sky-800 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-sky-800'

export function PublicInstructorPage({ instructorId }: { instructorId: string }) {
  const { user } = useAuth()
  const { navigate } = useAppPath()
  const [page, setPage] = useState<PublicInstructor | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let cancelled = false
    void fetchPublicInstructor(instructorId).then(result => {
      if (!cancelled) setPage(result)
    }).catch(err => { if (!cancelled) setError(formatAppError(err)) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [instructorId, attempt])
  useEffect(() => {
    if (!page) return
    const original = document.title
    document.title = `${page.name} · Courses · Deep Goal`
    return () => { document.title = original }
  }, [page])

  function followAppLink(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const { pathname, search, hash } = new URL(event.currentTarget.href)
    event.preventDefault()
    navigate(`${pathname}${search}${hash}`)
  }

  const downloads = [
    { label: 'Download for Android', url: env.androidAppUrl },
    { label: 'Download for iPhone', url: env.iosAppUrl },
  ].filter(item => /^https:\/\//.test(item.url))
  const content = <div className="flex flex-col gap-5 pb-16 pt-5 text-slate-900">
    {user?.id === instructorId && <a onClick={followAppLink} href={INSTRUCTOR_PUBLIC_PAGE_PATH} className="flex min-h-11 items-center text-sm font-semibold text-sky-800">← Edit your public page</a>}
    {loading ? <SkeletonCards label="Loading instructor and sessions" count={3} layout="course" />
      : error ? <><AlertMessage>We couldn’t load this instructor’s page. Please try again.</AlertMessage><Button onClick={() => { setLoading(true); setError(null); setAttempt(attempt + 1) }}>Try again</Button></>
      : !page ? <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold">This page isn’t available</h1>
        <p className="mt-3 text-sm text-slate-600">Ask your instructor for their current public page link or course code.</p>
      </section> : <>
        <section id="profile" className="scroll-mt-20 overflow-hidden rounded-2xl border border-sky-50 bg-white shadow-sm">
          <div className="bg-gradient-to-br from-sky-800 to-sky-700 px-6 py-5 text-white">
            <p className="text-xs font-semibold uppercase tracking-wide">Courses · Deep Goal</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">{page.name}</h1>
            {page.headline && <p className="mt-2 text-lg">{page.headline}</p>}
          </div>
          <div className="flex flex-col gap-4 p-6">
            <div className="flex items-center gap-3"><ProfileAvatar name={page.name} size="lg" /><h2 className="text-lg font-bold">Meet your instructor</h2></div>
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-600">{page.bio || 'Explore available sessions below and choose a course for your student.'}</p>
            <a href="#courses" className={primaryLink}><MaterialIcon name="event" size={20} /> Explore sessions</a>
          </div>
        </section>
        <section id="courses" aria-labelledby="courses-title" className="flex scroll-mt-20 flex-col gap-4">
          <div><h2 id="courses-title" className="text-xl font-bold">Courses & available times</h2>
            <p className="mt-1 text-sm text-slate-600">Browse freely. Create an account to add your student and finalize registration.</p></div>
          {page.courses.length === 0 && <p className="rounded-2xl border border-dashed border-slate-300 p-6 text-sm text-slate-600">New sessions haven’t been published yet. Check back here for courses and times.</p>}
          {page.courses.map((course, index) => {
            const hasSchedule = course.schedule.length > 0
            const available = !course.full && hasSchedule && (course.slot_minutes == null || course.slots.length > 0)
            return <article key={course.id} className="overflow-hidden rounded-xl border border-slate-100 bg-white shadow-sm">
              <CompactCourseHeader
                accent={accentForCourse(course.id, index)}
                title={course.name}
                aside={(
                  <span className="shrink-0 rounded-md bg-black/25 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white">
                    {available ? 'Open' : course.full ? 'Full' : 'No times'}
                  </span>
                )}
              />
              <div className="flex flex-col gap-4 p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-sky-50 p-4"><p className="text-xs font-semibold uppercase text-sky-800">Session price</p>
                  <p className="mt-1 text-lg font-bold">{course.price == null ? 'Ask instructor for pricing' : `${course.price.toFixed(2)} ${course.currency} per session`}</p>
                  {course.slot_minutes && <p className="mt-1 text-sm text-slate-600">{course.slot_minutes}-minute sessions</p>}
                </div>
                <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-semibold uppercase text-slate-500">Location</p>
                  <p className="mt-1 break-words text-sm">{course.location || 'Location to be confirmed'}</p>
                  <p className="mt-1 break-words text-xs text-slate-500">All times in {course.timezone}</p>
                </div>
              </div>
              {course.description && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-600">{course.description}</p>}
              {course.payment_terms && <p className="whitespace-pre-wrap text-sm text-slate-600">{course.payment_terms}</p>}
              <div><h4 className="font-semibold">Weekly schedule</h4>
                {!hasSchedule && <p className="mt-2 text-sm text-slate-600">There are no upcoming schedules. Check back for new session dates.</p>}
                <ul className="mt-2 flex flex-col gap-2">
                  {course.schedule.map((rule, index) => <li key={index} className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
                    <p className="font-medium">{weekdayLong(rule.day)} · {formatTimeRange12h(rule.start, rule.end)}</p>
                    <p className="mt-1 text-xs text-slate-500">From {formatDateOnlyForDisplay(rule.from)}{rule.until ? ` through ${formatDateOnlyForDisplay(rule.until)}` : ' · Ongoing'}</p>
                  </li>)}
                </ul>
              </div>
              {available && course.slot_minutes != null && <div>
                <h4 className="font-semibold">Choose an open session time</h4>
                <p className="mt-1 text-sm text-slate-600">Each time includes the open weekdays shown. Availability is checked again when you register. Individual dates may change.</p>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {course.slots.map(slot => <a key={slot.start} onClick={followAppLink} href={parentEnrollPath({ inviteCode: course.courseCode, slot: slot.start, createAccount: !user })}
                    className="interactive-card flex min-h-14 items-center justify-between gap-3 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sky-800 hover:bg-sky-50">
                    <span><span className="block font-semibold">{formatTime12h(slot.start)}</span><span className="text-xs">{weekdayListLabel(slot.days)}</span></span>
                    <span className="text-sm font-semibold">Register →</span>
                  </a>)}
                </div>
              </div>}
              {available && course.slot_minutes == null && <a className={primaryLink} onClick={followAppLink} href={parentEnrollPath({ inviteCode: course.courseCode, createAccount: !user })}>Register for this course</a>}
              {available && <p className="text-xs text-slate-500">Course code {course.courseCode}. Keep this code if you register on another device.</p>}
              </div>
            </article>
          })}
        </section>
        <section id="registration" className="flex scroll-mt-20 flex-col gap-3 rounded-2xl border border-sky-50 bg-sky-50 p-5">
          <h2 className="text-xl font-bold">Ready to join a course?</h2>
          <p className="text-sm text-slate-600">Choose a course above, create your parent account, and add your student to finish registration. Your spot is confirmed during enrollment.</p>
          {downloads.map(item => <a key={item.label} href={item.url} target="_blank" rel="noopener noreferrer" className={primaryLink}>{item.label}<MaterialIcon name="open_in_new" size={18} /></a>)}
          {!downloads.length && <p className="text-sm font-semibold text-sky-800">Mobile app coming soon. You can register and manage sessions on the web today.</p>}
          <a onClick={followAppLink} href={parentEnrollPath({ createAccount: !user })} className={primaryLink}>{user ? 'Continue to registration' : 'Create a parent account'}</a>
          {downloads.length > 0 && <p className="text-xs text-slate-600">After downloading, create an account and enter the course code shown above. Select your time again if you switch devices.</p>}
        </section>
      </>}
  </div>
  if (user?.role === 'instructor') return <InstructorShell activeTab="account" instructorName={user.fullName} onNavigate={navigate} screenTitle="Instructor profile"><div className="px-margin-screen">{content}</div></InstructorShell>
  return <ParentShell activePath={PARENT_COURSES_PATH} onNavigate={navigate} publicPreview={!user}>{content}</ParentShell>
}
