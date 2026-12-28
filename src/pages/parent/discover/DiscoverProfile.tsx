import { timeZoneLabel } from '../../../lib/timeZone/calendar'
import { useEffect, useRef, useState } from 'react'
import { Button, EmptyState, ProfileAvatar } from '../../../components/ui'
import { SkeletonCards } from '../../../components/ui/LoadingSkeleton'
import { fetchDiscoveryPhotos, type DiscoveryPhotos, type DiscoverCatalog, type DiscoverOffering, type OpenSession } from '../../../lib/api/discover'
import { formatTime12h, formatTimeRange12h, weekdayLong } from '../../../lib/courseSchedule'
import { formatDateOnlyForDisplay } from '../../../lib/dateOnly'
import { bookingReviewPath, familyWaitlistPath } from '../../../lib/appNavigation'
import { useAppPath } from '../../../hooks/useAppPath'

export function DiscoverProfile({catalog,instructorId,locationId,offering,error,retry}:{
  catalog:DiscoverCatalog|null; instructorId:string; locationId:string|null; offering?:string|null; error:boolean; retry:()=>void
}) {
  const {navigate} = useAppPath()
  const instructor=catalog?.instructors.find(t=>t.id===instructorId)
  const [photos,setPhotos]=useState<DiscoveryPhotos>()
  const [photoFailed,setPhotoFailed]=useState(false)
  const [attempt,retryPhotos]=useState(0)
  const [photoSource, setPhotoSource] = useState({ instructor, attempt })
  if (photoSource.instructor !== instructor || photoSource.attempt !== attempt) {
    setPhotoSource({ instructor, attempt })
    setPhotos(undefined)
    setPhotoFailed(false)
  }
  const heading=useRef<HTMLHeadingElement>(null)
  useEffect(()=>{
    if(!instructor) return
    heading.current?.focus({preventScroll:true})
    heading.current?.scrollIntoView({block:'nearest'})
  },[instructor])
  useEffect(()=>{
    if(!instructor) return
    let active=true
    void fetchDiscoveryPhotos(instructor.id).then(result=>{
      if(active) setPhotos(result)
    }).catch(()=>{if(active)setPhotoFailed(true)})
    return ()=>{active=false}
  },[instructor,attempt])

  if(error) return <Button type="button" onClick={retry}>Retry loading courses</Button>
  if(!catalog) return <SkeletonCards count={2} label="Loading courses"/>
  if(!instructor) return <EmptyState icon="event_busy" title="No open Sessions" description="Check again for new times from this instructor." action={<Button onClick={retry}>Refresh availability</Button>} />
  const courses=instructor.offerings.filter(c=>!offering || offering===c.id || offering===c.name)
  const venues=new Map<string,OpenSession>()
  for(const course of courses) {
    course.slots.forEach((slot,index)=>{
      const id=course.locationIds[index]
      if(!locationId || locationId===id) venues.set(id,slot)
    })
  }
  return <section className="grid min-w-0 gap-5 overflow-x-hidden py-4 text-primary">
    <header className="grid min-w-0 gap-3 px-1 py-2">
      <div className="flex min-w-0 items-center gap-4">
        <ProfileAvatar name={instructor.name} avatarUrl={photos?.avatar} size="2xl"/>
        <div className="min-w-0 break-words">
          <h2 ref={heading} tabIndex={-1} className="scroll-mt-24 text-2xl font-bold">{instructor.name}</h2>
          {instructor.headline && <p className="text-sm font-medium">{instructor.headline}</p>}
        </div>
      </div>
      <Button type="button" variant="secondary" className="justify-self-start" onClick={() => navigate(familyWaitlistPath(instructor.id))}>Join instructor waitlist</Button>
      {instructor.about && <p className="whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">{instructor.about}</p>}
      {photoFailed && <button type="button" className="justify-self-start text-sm underline" onClick={()=>retryPhotos(n=>n+1)}>Retry photos</button>}
    </header>
    {!venues.size && <p>No open sessions at this location.</p>}
    {[...venues].map(([id,venue])=><section key={id} className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,32%)]">
      <aside className="min-w-0 overflow-hidden rounded-2xl border border-border bg-white shadow-sm lg:col-start-2 lg:row-start-1">
        {photos?.locations?.[id] && <img src={photos.locations?.[id]} alt={venue.venue || 'Teaching location'}
          className="aspect-[5/3] max-h-60 w-full object-cover" onError={event=>{event.currentTarget.hidden=true;setPhotoFailed(true)}} key={photos.locations?.[id]}/>}
        <div className="grid gap-1 break-words p-4">
          <h3 className="text-lg font-bold">{venue.venue || 'Location to confirm'}</h3>
          {venue.address && <p className="text-sm">{venue.address}</p>}
          {venue.notes && <p className="whitespace-pre-line text-sm text-slate-600">{venue.notes}</p>}
        </div>
      </aside>
      <div className="grid min-w-0 gap-3 lg:col-start-1 lg:row-start-1">
        <h3 className="text-lg font-bold">Available Session times</h3>
        {courses.filter(c=>c.locationIds.includes(id)).map(course=>
          <CourseTimes key={course.id} course={course} locationId={id}/>)}
      </div>
    </section>)}
  </section>
}

function CourseTimes({course,locationId}:{course:DiscoverOffering; locationId:string}) {
  const {navigate,search}=useAppPath()
  const childId = new URLSearchParams(search).get('childId')
  // Keep separate seasons distinct even when the same weekday and time recur.
  const groups = new Map<string, OpenSession[]>()
  const available = course.slots
    .filter((session, index) => course.locationIds[index] === locationId && (session.remaining > 0 || session.waitlist))
    .sort((a, b) => a.day - b.day || a.from.localeCompare(b.from) || a.start.localeCompare(b.start))
  for (const session of available) {
    const key = [session.day, session.from, session.until].join('/')
    const group = groups.get(key)
    if (group) group.push(session)
    else groups.set(key, [session])
  }

  return <article className="grid min-w-0 gap-4 rounded-2xl border border-border bg-white p-4 shadow-sm sm:p-5">
    <header className="grid gap-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h4 className="min-w-0 break-words text-lg font-bold">{course.name}</h4>
        <strong className="tabular-nums">${course.price.toFixed(2)} USD</strong>
      </div>
      <p className="text-sm text-slate-600">{course.format} · {course.minutes} min · Weekly · {timeZoneLabel(course.timezone)}</p>
      {course.description && <p className="break-words text-sm leading-relaxed">{course.description}</p>}
    </header>
    {[...groups].map(([key, sessions]) => {
      const {day, from, until} = sessions[0]
      const weekday = weekdayLong(day)
      const dates = until ? formatDateOnlyForDisplay(from) + ' – ' + formatDateOnlyForDisplay(until)
        : 'From ' + formatDateOnlyForDisplay(from)
      return <div key={key} role="group" aria-label={weekday + ', ' + dates}
        className="grid min-w-0 gap-2 border-t border-border pt-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <strong className="text-sm">{weekday}</strong>
          <span className="text-xs text-slate-600">{dates}</span>
        </div>
        <div className="flex min-w-0 flex-wrap gap-2">
          {sessions.map(session => {
            const spots = session.remaining <= 0 ? 'Join waitlist' : session.remaining === 1 ? '1 spot left' : session.remaining + ' spots left'
            const range = formatTimeRange12h(session.start, session.end)
            return <button key={session.id + session.start} type="button"
              aria-label={weekday + ', ' + range + ', ' + spots} title={range}
              onClick={() => navigate(bookingReviewPath(course.id, session.id, session.start, childId))}
              className="grid min-h-11 min-w-24 place-content-center gap-0.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-center tabular-nums hover:border-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary hover:bg-aqua-mist">
              <span className="text-sm font-bold leading-tight">{formatTime12h(session.start)}</span>
              <span className="text-xs leading-tight">{spots}</span>
            </button>
          })}
        </div>
      </div>
    })}
  </article>
}
