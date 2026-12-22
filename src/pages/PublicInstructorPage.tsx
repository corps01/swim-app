import { useEffect, useState, type MouseEvent } from 'react'
import { ParentShell } from '../components/navigation/ParentShell'
import { InstructorShell } from '../components/navigation/InstructorShell'
import { AlertMessage, Button, MaterialIcon, ProfileAvatar } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useAppPath } from '../hooks/useAppPath'
import { fetchPublicInstructor, type PublicInstructor } from '../lib/api/publicInstructor'
import { familyWaitlistPath, bookingReviewPath, INSTRUCTOR_PUBLIC_PAGE_PATH, parentEnrollPath, PARENT_COURSES_PATH } from '../lib/appNavigation'
import { formatTime12h, formatTimeRange12h, weekdayLong } from '../lib/courseSchedule'
import { formatDateOnlyForDisplay } from '../lib/dateOnly'
import { env } from '../lib/env'
import { formatAppError } from '../lib/errors'
import { accentForCourse } from '../lib/courseAccent'
import { CompactCourseHeader } from '../components/home/CompactCourseHeader'
import { SkeletonCards } from '../components/ui/LoadingSkeleton'
import { ReferenceMap } from '../components/maps/ReferenceMap'
import { discoverZoom } from '../lib/api/discover'

const primaryLink = 'flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#0B2545] px-4 py-3 text-center text-sm font-semibold text-white hover:bg-[#133663]'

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
  const content = <div className="min-w-0 w-full overflow-x-hidden bg-[#F8FAFC] px-6 py-6 text-[#334155] lg:px-10">
    {user?.id === instructorId && <a onClick={followAppLink} href={INSTRUCTOR_PUBLIC_PAGE_PATH} className="flex min-h-11 items-center text-sm font-semibold text-sky-800">← Edit your public page</a>}
    {loading ? <SkeletonCards label="Loading instructor and sessions" count={3} layout="course" />
      : error ? <><AlertMessage>We couldn’t load this instructor’s page. Please try again.</AlertMessage><Button onClick={() => { setLoading(true); setError(null); setAttempt(attempt + 1) }}>Try again</Button></>
      : !page ? <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold">This page isn’t available</h1>
        <p className="mt-3 text-sm text-slate-600">Ask your instructor for their current public page link or course code.</p>
      </section> : <>
        <section id="profile" className="scroll-mt-20 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center gap-4">
            <ProfileAvatar name={page.name} size="lg" />
            <div className="min-w-0 flex-1"><p className="text-xs font-semibold uppercase tracking-wide text-[#0284C7]">Instructor profile</p><h1 className="mt-1 text-3xl font-bold tracking-tight text-[#0B2545]">{page.name}</h1>{page.headline && <p className="mt-1 text-base text-[#334155]">{page.headline}</p>}</div>
            <a href="#courses" className={primaryLink}><MaterialIcon name="event" size={20} /> Explore courses</a>
            {user?.role !== 'instructor' && <a href={familyWaitlistPath(instructorId)} onClick={followAppLink}
              className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-sky-900">Join instructor waitlist</a>}
          </div>
          <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold text-[#0B2545]"><span className="rounded-full bg-[#EFF8FF] px-3 py-1.5">{page.facilities.length || 1} teaching location{page.facilities.length === 1 ? '' : 's'}</span><span className="rounded-full bg-[#EFF8FF] px-3 py-1.5">{page.courses.length} courses</span></div>
        </section>
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs"><h2 className="text-xl font-bold text-[#0B2545]">About {page.name}</h2><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#334155]">{page.bio || 'Explore available sessions below and choose a course for your student.'}</p><h3 className="mt-6 text-base font-bold text-[#0B2545]">Teaching style</h3><p className="mt-2 text-sm leading-relaxed text-[#334155]">Personalized instruction with clear session goals and supportive coaching.</p></section>
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs"><h2 className="text-xl font-bold text-[#0B2545]">Teaching locations</h2>{page.facilities[0] && <ReferenceMap mode="search" approximate readOnly value={{ lat: 39.962, lng: -83.000 }} defaultZoom={discoverZoom} pins={page.facilities.map(facility => ({ id: facility.id, lat: 39.962, lng: -83.000, label: facility.name, instructorName: page.name }))} headerLabel="Approximate map" />}<div className="mt-4 grid gap-3 sm:grid-cols-2">{page.facilities.map(facility => <div key={facility.id} className="rounded-xl bg-[#EFF8FF] p-4"><h3 className="font-bold text-[#0B2545]">{facility.name}</h3><p className="mt-1 text-xs text-[#334155]">{facility.neighborhood || facility.address || 'Location details shared after booking'}</p><div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold"><span className="rounded-full bg-white px-2 py-1">{facility.pool_type || 'Facility'}</span><span className="rounded-full bg-white px-2 py-1">{facility.access_type || 'Public'}</span></div></div>)}</div></section>
        </div>
        <section id="courses" aria-labelledby="courses-title" className="flex scroll-mt-20 flex-col gap-4">
          <div><h2 id="courses-title" className="text-2xl font-bold text-[#0B2545]">Courses offered by {page.name}</h2>
            <p className="mt-1 text-sm text-[#334155]">Browse course details, schedules, and available session times.</p></div>
          {page.courses.length === 0 && <p className="rounded-2xl border border-dashed border-slate-300 p-6 text-sm text-slate-600">New sessions haven’t been published yet. Check back here for courses and times.</p>}
          <div className="grid gap-6 xl:grid-cols-2">{page.courses.map((course, index) => {
            const hasSchedule = course.schedule.length > 0
            const openSlots = (course.openSlots ?? []).filter(slot=>slot.remaining_spots>0)
            const available = !course.full && hasSchedule && openSlots.length > 0
            return <article key={course.id} className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs transition-all hover:border-[#0284C7]/40 hover:shadow-md">
              <div className="relative aspect-[16/9] bg-gradient-to-br from-[#0B2545] via-[#0369A1] to-[#38BDF8] p-4"><span className="rounded-full bg-[#0B2545]/85 px-2.5 py-1 text-xs font-semibold text-white">{openSlots.length} open slots</span></div>
              <CompactCourseHeader
                accent={accentForCourse(course.id, index)}
                title={course.name}
                aside={(
                  <span className="shrink-0 rounded-md bg-black/25 px-1.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-white">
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
                  {openSlots.map(slot => <button key={slot.id+slot.start} type="button" disabled={user?.role==='instructor'}
                    onClick={()=>navigate(bookingReviewPath(course.id,slot.id,slot.start))}
                    className="interactive-card flex min-h-14 items-center justify-between gap-3 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sky-800 hover:bg-sky-50">
                    <span><span className="block font-semibold">{formatTime12h(slot.start)}</span><span className="text-xs">{weekdayLong(slot.day)} · {slot.remaining_spots} spot{slot.remaining_spots === 1 ? '' : 's'} open</span></span>
                    <span className="text-sm font-semibold">{user?.role==='instructor'?'Parent booking':user?'Book now →':'Sign in to book →'}</span>
                  </button>)}
                </div>
              </div>}
              {available && <p className="text-xs text-slate-500">Course code {course.courseCode}. Keep this code if you register on another device.</p>}
              </div>
            </article>
          })}</div>
        </section>
        {page.facilities.length > 0 && <section className="flex flex-col gap-3"><h2 className="text-xl font-bold">Facilities</h2><div className="grid gap-3 sm:grid-cols-2">{page.facilities.map(facility => <article key={facility.id} className="rounded-xl bg-[#EFF8FF] p-4"><h3 className="font-semibold text-[#0B2545]">{facility.name}</h3><p className="mt-1 text-sm text-slate-600">{[facility.neighborhood, facility.address].filter(Boolean).join(' · ') || 'Location details available after booking'}</p><div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold"><span className="rounded-lg bg-white px-2 py-1">{facility.pool_type ?? 'Facility'}</span><span className="rounded-lg bg-white px-2 py-1">{facility.access_type ?? 'Access details'}</span></div></article>)}</div></section>}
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
