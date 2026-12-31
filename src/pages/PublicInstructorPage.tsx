import { timeZoneLabel } from '../lib/timeZone/calendar'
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
import { PublicPlace } from '../components/locations/PublicPlace'
import { APP_NAME } from '../lib/brand'
import { bookingPriceLabel, money } from '../lib/billing'

const primaryLink = 'flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-center text-sm font-semibold text-white hover:bg-primary-hover'

function seasonLabel(rule: { from: string; until: string | null }) {
  return formatDateOnlyForDisplay(rule.from) + (rule.until ? ` – ${formatDateOnlyForDisplay(rule.until)}` : ' · Ongoing')
}

export function PublicInstructorPage({ instructorId }: { instructorId: string }) {
  const { user } = useAuth()
  const { navigate } = useAppPath()
  const [page, setPage] = useState<PublicInstructor | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [openedAt] = useState(() => Date.now())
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
    document.title = `${page.name} · Courses · ${APP_NAME}`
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
  const content = <div className="grid min-w-0 w-full gap-4 overflow-x-hidden sm:gap-6 py-5 text-slate-700">
    {user?.id === instructorId && <a onClick={followAppLink} href={INSTRUCTOR_PUBLIC_PAGE_PATH} className="flex min-h-11 items-center text-sm font-semibold text-sky-800">← Edit your public page</a>}
    {loading ? <SkeletonCards label="Loading instructor and sessions" count={3} layout="course" />
      : error ? <><AlertMessage>We couldn’t load this instructor’s page. Please try again.</AlertMessage><Button onClick={() => { setLoading(true); setError(null); setAttempt(attempt + 1) }}>Try again</Button></>
      : !page ? <section>
        <h1 className="text-2xl font-bold">This page isn’t available</h1>
        <p className="mt-3 text-sm text-slate-600">Ask your instructor for their current public page link or course code.</p>
      </section> : <>
        <section id="profile" className="scroll-mt-20">
          <div className="flex flex-wrap items-center gap-4">
            <ProfileAvatar name={page.name} size="lg" />
            <div className="min-w-0 flex-1 basis-48"><h1 className="break-words text-2xl sm:text-3xl font-bold tracking-tight text-primary">{page.name}</h1>{page.business_name?.trim() && page.business_name.trim() !== page.name && <p className="mt-1 break-words text-base font-semibold text-slate-900">{page.business_name}</p>}{page.headline && <p className="mt-1 text-base text-slate-700">{page.headline}</p>}</div>
            <a href="#courses" className={primaryLink}><MaterialIcon name="event" size={20} /> Explore courses</a>
            {user?.role !== 'instructor' && <a href={familyWaitlistPath(instructorId)} onClick={followAppLink}
              className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-sky-900">Join instructor waitlist</a>}
          </div>
          <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold text-primary">
            {page.facilities.length > 0 && <span className="rounded-full bg-aqua-mist px-3 py-1.5">{page.facilities.length} teaching location{page.facilities.length === 1 ? '' : 's'}</span>}
            <span className="rounded-full bg-aqua-mist px-3 py-1.5">{page.courses.length} {page.courses.length === 1 ? 'course' : 'courses'}</span>
          </div>
        </section>
        {page.bio && <section className="flat-section"><h2 className="text-xl font-bold text-primary">About {page.name}</h2>
          <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">{page.bio}</p></section>}
        <section id="courses" aria-labelledby="courses-title" className="flex scroll-mt-20 flex-col gap-4">
          <div><h2 id="courses-title" className="text-2xl font-bold text-primary">Courses</h2>
            {page.courses.length > 0 && <p className="mt-1 text-sm text-slate-700">Pick a weekly time and keep it all season. Your instructor confirms each request.{user ? '' : ' You’ll sign in first.'}</p>}</div>
          {page.courses.length === 0 && <p className="rounded-2xl bg-surface-container-low p-card-padding text-sm text-slate-600">New sessions haven’t been published yet. Check back here for courses and times.</p>}
          <div className="flat-grid grid xl:grid-cols-2 xl:gap-x-10">{page.courses.map((course, index) => {
            const hasSchedule = course.schedule.length > 0
            const openSlots = (course.openSlots ?? []).filter(slot=>slot.remaining_spots>0)
            const wholeSession = course.slot_minutes == null
            const early = Boolean(course.opensAt && new Date(course.opensAt).getTime() > openedAt), closed = Boolean(course.closesAt && new Date(course.closesAt).getTime() <= openedAt)
            const available = !course.full && !early && !closed && hasSchedule && openSlots.length > 0
            // Slots come back even when taken, so an empty list means these times cannot be booked here.
            const full = course.full || Boolean(course.openSlots?.length && !openSlots.length)
            const state = !hasSchedule ? 'No times' : early ? `Opens on ${new Date(course.opensAt!).toLocaleDateString(undefined, { timeZone: course.timezone, month: 'short', day: 'numeric', year: 'numeric' })}`
              : closed ? 'Bookings closed' : full ? 'Full' : wholeSession ? 'Join with a code' : available ? `${openSlots.length} ${openSlots.length === 1 ? 'time' : 'times'} open` : 'No times open'
            return <article key={course.id}>
              <CompactCourseHeader
                accent={accentForCourse(course.id, index)}
                title={course.name}
                aside={(
                  <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    {state}
                  </span>
                )}
              />
              <div className="flex flex-col gap-3 pt-2">
              <div>
                  <p className="font-bold">{wholeSession && Number(course.price) > 0 ? `${money(course.price, course.currency)} per Session` : bookingPriceLabel(course.price, course.currency)}</p>
                  <p className="mt-1 break-words text-sm text-slate-600">{[course.slot_minutes && `${course.slot_minutes}-minute sessions`, course.location || 'Location to be confirmed', timeZoneLabel(course.timezone)].filter(Boolean).join(' · ')}</p>
              </div>
              {course.description && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-600">{course.description}</p>}
              {course.payment_terms && <p className="whitespace-pre-wrap text-sm text-slate-600">{course.payment_terms}</p>}
              {!hasSchedule && <p className="text-sm text-slate-600">No upcoming times yet. Check back soon.</p>}
              {hasSchedule && !available && <ul className="grid gap-2">
                {course.schedule.map((rule, index) => <li key={index} className="text-sm">
                  <p className="font-medium">{weekdayLong(rule.day)} · {formatTimeRange12h(rule.start, rule.end)}</p>
                  <p className="mt-1 text-xs text-slate-500">{seasonLabel(rule)}</p>
                </li>)}
              </ul>}
              {state === 'Join with a code' && <p className="text-sm text-slate-600">Ask your instructor for the course code to join.</p>}
              {state === 'Full' && !wholeSession && course.waitlist_enabled && user?.role !== 'instructor' && <a onClick={followAppLink}
                href={parentEnrollPath({ instructorId, offering: course.id, createAccount: !user })}
                className="inline-flex min-h-11 items-center justify-self-start self-start rounded-xl border border-slate-300 px-4 text-sm font-semibold text-sky-900">Join waitlist</a>}
              {available && course.slot_minutes != null && <div>
                <div className="grid gap-3">
                  {course.schedule.map((rule, index) => {
                    const times = openSlots.filter(slot => slot.day === rule.day && slot.start >= rule.start && slot.start < rule.end)
                    return times.length > 0 && <div key={index} role="group" aria-label={weekdayLong(rule.day)} className="grid gap-2">
                      <p className="flex flex-wrap items-baseline gap-x-3 text-sm"><strong>{weekdayLong(rule.day)}</strong><span className="text-xs text-slate-500">{seasonLabel(rule)}</span></p>
                      <div className="flex flex-wrap gap-2">
                        {times.map(slot => <button key={slot.id+slot.start} type="button" disabled={user?.role==='instructor'}
                          onClick={()=>navigate(bookingReviewPath(course.id,slot.id,slot.start))}
                          aria-label={`${weekdayLong(slot.day)} ${formatTime12h(slot.start)}, ${slot.remaining_spots} spot${slot.remaining_spots === 1 ? '' : 's'} left`}
                          className="grid min-h-11 min-w-24 place-content-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-center text-slate-900 hover:border-secondary disabled:opacity-70">
                          <span className="text-sm font-bold tabular-nums">{formatTime12h(slot.start)}</span>
                          <span className="text-xs">{slot.remaining_spots} spot{slot.remaining_spots === 1 ? '' : 's'} left</span>
                        </button>)}
                      </div>
                    </div>
                  })}
                </div>
              </div>}
              </div>
            </article>
          })}</div>
        </section>
        {page.facilities.length > 0 && <section className="flex flex-col gap-3"><h2 className="text-xl font-bold text-primary">Teaching locations</h2>
          <div className="flat-grid grid sm:grid-cols-2 sm:gap-x-10">{page.facilities.map(facility => <article key={facility.id}>
            <h3 className="font-semibold text-primary">{facility.name}</h3>
            <PublicPlace place={facility}/>
            {(facility.pool_type || facility.access_type) && <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold capitalize">{[facility.pool_type, facility.access_type].filter(Boolean).map(tag => <span key={tag} className="rounded-lg bg-slate-100 px-2 py-1">{tag}</span>)}</div>}
          </article>)}</div></section>}
        <section id="registration" className="flex scroll-mt-20 flex-col gap-3 rounded-2xl bg-slate-100 p-4 sm:p-5">
          <h2 className="text-xl font-bold">Ready to join a course?</h2>
          <p className="text-sm text-slate-600">Pick a time above, create your account and add the student. Your instructor confirms the place.</p>
          {downloads.map(item => <a key={item.label} href={item.url} target="_blank" rel="noopener noreferrer" className={primaryLink}>{item.label}<MaterialIcon name="open_in_new" size={18} /></a>)}
          {!downloads.length && <p className="text-sm font-semibold text-sky-800">Everything works in your phone’s browser. No app needed.</p>}
          <a onClick={followAppLink} href={parentEnrollPath({ createAccount: !user })} className={primaryLink}>{user ? 'Find a course' : 'Create a parent account'}</a>
          {downloads.length > 0 && <p className="text-xs text-slate-600">After downloading, create an account and choose your time again.</p>}
        </section>
      </>}
  </div>
  if (user?.role === 'instructor') return <InstructorShell activeTab="account" instructorName={user.fullName} onNavigate={navigate} screenTitle="Instructor profile"><div className="px-margin-screen">{content}</div></InstructorShell>
  return <ParentShell activePath={PARENT_COURSES_PATH} onNavigate={navigate} publicPreview={!user} screenTitle="Instructor profile">{content}</ParentShell>
}
