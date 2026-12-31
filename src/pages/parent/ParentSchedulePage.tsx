import { useStudentWords } from '../../contexts/useStudentWords'
import { useRef, useState } from 'react'
import { OpeningPicker } from '../../components/parent/schedule/OpeningPicker'
import { ScheduleReview } from '../../components/parent/schedule/ScheduleReview'
import { WeeklyPicker } from '../../components/parent/schedule/WeeklyPicker'
import { ParentShell } from '../../components/navigation/ParentShell'
import { AlertMessage, EmptyState, Field, MaterialIcon } from '../../components/ui'
import { ActionButton } from '../../components/ui/ActionButton'
import { SkeletonCards, SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { WorkspaceTabs } from '../../components/ui/WorkspaceTabs'
import { controlClass } from '../../components/ui/styles'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { useLoaded } from '../../hooks/useLoaded'
import { fetchDiscoverCatalog } from '../../lib/api/discover'
import type { ScheduleKind, SessionOpening } from '../../lib/api/schedule'
import { fetchParentSwimmers } from '../../lib/api/swimmers'
import { PARENT_BOOKINGS_PATH, PARENT_COURSES_PATH, parentCreateSwimmerPath, parentEnrollPath } from '../../lib/appNavigation'
import { baseLabel, draftPath, fetchLinkedSession, parentBookingsPath, parseDraft, pickKey, scheduleError, togglePick, timeRange, type Draft, type Pick } from '../../lib/familySchedule'
import { shiftCalendarDate } from '../../lib/instructorCalendar'
import { clockLabel, sessionDateLabel, weekdayLabel, zoneLabel } from '../../lib/scheduleText'
import { formatDeviceCalendarDateKey, isoWeekdayFromDateKey } from '../../lib/timeZone/calendar'

const tabs: { id: ScheduleKind; label: string }[] = [{ id: 'one_time', label: 'One time' }, { id: 'weekly', label: 'Every week' }, { id: 'block', label: 'Between dates' }]

export default function ParentSchedulePage() {
  const words = useStudentWords()
  const { user } = useAuth()
  const { search, navigate, replace, goBack } = useAppPath()
  // The server refuses anything already over in the course's own time zone.
  const today = formatDeviceCalendarDateKey()
  const parsed = parseDraft(search), { original } = parsed, from = parsed.from && parsed.from > today ? parsed.from : today
  const draft: Draft = parsed.kind === 'block' ? { ...parsed, from, until: parsed.until ?? shiftCalendarDate(from, 27) } : parsed
  const family = useLoaded(user?.id ?? null, () => fetchParentSwimmers(user!.id))
  const catalog = useLoaded(user && draft.kind !== 'reschedule' ? 'catalog' : null, fetchDiscoverCatalog)
  const current = useLoaded(original?.date && draft.childId && draft.courseId ? [draft.childId, draft.courseId, original.date, original.start].join() : null,
    () => fetchLinkedSession({ childId: draft.childId!, courseId: draft.courseId!, date: original!.date!, start: original!.start }))
  /** Real times of chosen openings: a moved Session's identity is not when it happens. */
  const [labels, setLabels] = useState<Record<string, string>>({})
  const heading = useRef<HTMLDivElement>(null)

  const students = family.data ?? [], names = new Map(students.map(s => [s.id, s.firstName]))
  const child = students.find(s => s.id === draft.childId) ?? (students.length === 1 ? students[0] : undefined)
  const own = new Map(students.flatMap(s => s.enrollments).filter(e => e.courseId && e.status !== 'inactive').map(e => [e.courseId!, e.courseName ?? 'Course']))
  const listed = new Map((catalog.data?.instructors ?? []).flatMap(t => t.offerings.filter(o => !own.has(o.id)).map(o => [o.id, `${o.name} with ${t.name}`] as const)))
  const known = (id?: string) => id && (own.has(id) || listed.has(id)) ? id : undefined
  const courseId = known(draft.courseId) ?? (!draft.courseId && own.size === 1 ? [...own.keys()][0] : undefined)
  const courseName = (id: string) => own.get(id) ?? listed.get(id) ?? 'Course'
  const session = current.data?.session
  // A weekly place needs room in the whole course, unless this student already has one. Single Sessions do not.
  const teacher = catalog.data?.instructors.find(t => t.offerings.some(o => o.id === courseId)), offering = teacher?.offerings.find(o => o.id === courseId)
  const fullWeekly = draft.kind === 'weekly' && offering && !offering.slots.some(s => s.remaining > 0) && !child?.enrollments.some(e => e.courseId === courseId && e.status !== 'inactive' && !e.datedOnly)

  const update = (next: Partial<Draft>) => replace(draftPath({ ...draft, childId: child?.id, courseId, ...next }))
  const choose = (pick: Pick, opening: SessionOpening) => {
    setLabels(all => ({ ...all, [pickKey(pick)]: `${sessionDateLabel(opening.date)} · ${clockLabel(opening.start)}` }))
    update({ picks: togglePick(draft.picks, pick, Boolean(original)) })
  }
  /** Dates left out for one student's weekday go when that time goes. */
  const skipsWithout = (pick: Pick) => draft.skip.filter(s => !s.startsWith(pick.child + '~') || String(isoWeekdayFromDateKey(s.split('~')[1])) !== pick.on)
  const remove = (pick: Pick) => update({ picks: draft.picks.filter(p => pickKey(p) !== pickKey(pick)), skip: skipsWithout(pick) })
  const chosen = (pick: Pick) => labels[pickKey(pick)] ?? (pick.on.length > 1 ? baseLabel(pick) : `${weekdayLabel(Number(pick.on))}s · ${clockLabel(pick.start)}`)
  const siblings = students.filter(s => s.id !== child?.id && !draft.picks.some(p => p.child === s.id))
  const weekly = draft.kind === 'weekly' || draft.kind === 'block' || original?.weekly
  const scope = (value: boolean) => update({ original: { ...original!, weekly: value }, picks: [], week: undefined })

  const body = () => {
    if (family.error && !family.data) return <div className="grid justify-items-start gap-3"><AlertMessage>{scheduleError(family.error)}</AlertMessage><ActionButton variant="secondary" onClick={family.reload}>Try again</ActionButton></div>
    if (!family.data || (draft.courseId && !courseId && !catalog.data && !catalog.error && draft.kind !== 'reschedule')) return <SkeletonCards layout="session" count={2} label={`Loading your ${words.many}`} />
    if (!students.length) return <EmptyState icon="person_add" title={`Add ${words.one} first`} action={<ActionButton onClick={() => navigate(parentCreateSwimmerPath(PARENT_COURSES_PATH))}>Add {words.one}</ActionButton>} />
    if (draft.review && draft.picks.length && user) return <ScheduleReview draft={draft} userId={user.id}
      enrolled={(id, course) => Boolean(students.find(s => s.id === id)?.enrollments.some(e => e.courseId === course && e.status !== 'inactive' && !e.datedOnly))}
      onChange={next => replace(draftPath(next))} onEdit={(childId, course) => replace(draftPath({ ...draft, childId, courseId: course, review: false }))}
      onSent={id => replace(parentBookingsPath({ view: 'requests', request: id }))} />
    if (draft.kind === 'reschedule' && (!original || !child || !courseId)) return <EmptyState icon="event_busy" title="Choose a Session to reschedule" action={<ActionButton onClick={() => navigate(PARENT_BOOKINGS_PATH)}>My bookings</ActionButton>} />
    return <>
      {original ? <section className="grid gap-3 rounded-2xl bg-surface-container-low p-card-padding" aria-label="Current time">
        <div className="text-sm">
          <h2 className="text-base font-bold">{child!.firstName} · {courseName(courseId!)}</h2>
          {original.weekly ? <p>Now: {weekdayLabel(original.day)}s at {clockLabel(original.start)}{session ? ` ${zoneLabel(session.timezone, session.starts_at)}` : ''}</p>
            : session ? <p>Now: {sessionDateLabel(session.date)} · {timeRange(session)} · {session.place}</p>
              : current.error ? <p>Couldn’t load the current Session. <button type="button" className="min-h-11 font-semibold text-action underline" onClick={current.reload}>Try again</button></p>
                : current.data ? <p>This Session is no longer booked.</p> : <p>Loading the current time…</p>}
          <p className="text-on-surface-variant">This stays booked until the instructor approves a new time.</p>
        </div>
        {original.date && !session?.one_time && <div role="group" aria-label="What to change" className="grid grid-cols-2 gap-1 rounded-xl bg-surface-container p-1">
          {([['This Session', false], [`Every ${weekdayLabel(original.day)}`, true]] as const).map(([label, value]) => <button key={label} type="button" aria-pressed={original.weekly === value} onClick={() => { if (original.weekly !== value) scope(value) }}
            className={'min-h-11 rounded-lg px-2 text-sm font-semibold ' + (original.weekly === value ? 'bg-surface text-action shadow-sm' : 'text-on-surface-variant')}>{label}</button>)}
        </div>}
      </section> : <>
        <WorkspaceTabs id="schedule" label="How often" items={tabs} active={draft.kind} className="grid-cols-3"
          onSelect={kind => update({ kind, picks: [], skip: [] })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="schedule-student" label={words.One}><select id="schedule-student" className={controlClass} value={child?.id ?? ''} onChange={event => update({ childId: event.target.value })}>
            <option value="" disabled>Choose {words.one}</option>{students.map(s => <option key={s.id} value={s.id}>{s.firstName} {s.lastName}</option>)}</select></Field>
          <Field id="schedule-course" label="Course"><select id="schedule-course" className={controlClass} value={courseId ?? ''} onChange={event => update({ courseId: event.target.value })}>
            <option value="" disabled>Choose a course</option>
            {own.size > 0 && <optgroup label="Your courses">{[...own].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</optgroup>}
            {listed.size > 0 && <optgroup label="Other courses">{[...listed].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</optgroup>}
          </select></Field>
        </div>
        {catalog.error ? <p className="text-sm text-on-surface-variant">Other courses couldn’t be loaded. <button type="button" className="min-h-11 font-semibold text-action underline" onClick={catalog.reload}>Try again</button></p> : null}
      </>}
      <div id="schedule-panel" ref={heading} role={original ? undefined : 'tabpanel'} aria-labelledby={original ? undefined : `schedule-${draft.kind}`} className="grid gap-4">
        {!own.size && !listed.size && !catalog.loading ? <EmptyState icon="search" title="No courses to book yet" action={<ActionButton onClick={() => navigate(parentEnrollPath({ from: PARENT_BOOKINGS_PATH }))}>Find a course</ActionButton>} />
          : !child || !courseId ? <p className="text-sm text-on-surface-variant">Choose who is coming and a course to see open times.</p>
            : draft.kind === 'weekly' && !catalog.data && !catalog.error ? <SkeletonRows label="Finding open times" />
            : fullWeekly ? <EmptyState icon="event_busy" title="This course is full for weekly times" description={offering.slots.some(s => s.waitlist) ? 'Join the waitlist, or use One time to book a single Session.' : 'Use One time to book a single Session.'}
              action={offering.slots.some(s => s.waitlist) ? <ActionButton onClick={() => navigate(parentEnrollPath({ instructorId: teacher!.id, offering: courseId, childId: child.id, from: PARENT_BOOKINGS_PATH }))}>Join waitlist</ActionButton> : undefined} />
            : weekly ? <WeeklyPicker draft={draft} childId={child.id} courseId={courseId} today={today} names={names}
              onPick={(pick, closed) => {
                const picks = togglePick(draft.picks, pick, Boolean(original)), kept = picks.some(p => pickKey(p) === pickKey(pick))
                update({ picks, skip: [...skipsWithout(pick), ...(kept ? closed.map(date => `${child.id}~${date}`) : [])] })
              }}
              onRange={(from, until) => update({ from, until, picks: [], skip: [] })}
              onSkip={(date, out) => update({ skip: out ? [...draft.skip, `${child.id}~${date}`] : draft.skip.filter(s => s !== `${child.id}~${date}`) })} />
              : <OpeningPicker draft={draft} childId={child.id} courseId={courseId} today={today} names={names} onPick={choose} onWeek={week => update({ week })} />}
      </div>
      {draft.picks.length > 0 && <section aria-label="Chosen times" className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 grid gap-2 rounded-2xl bg-surface p-3 shadow-lg md:bottom-4">
        <ul className="max-h-36 overflow-y-auto">{draft.picks.map(pick => <li key={pickKey(pick)} className="flex items-center justify-between gap-2 text-sm">
          <span className="min-w-0 break-words"><strong>{names.get(pick.child)}</strong> {chosen(pick)}{new Set(draft.picks.map(p => p.course)).size > 1 ? ` · ${courseName(pick.course)}` : ''}</span>
          <button type="button" aria-label={`Remove ${names.get(pick.child)}, ${chosen(pick)}`} className="grid size-11 shrink-0 place-items-center rounded-lg text-on-surface-variant hover:bg-surface-container" onClick={() => remove(pick)}><MaterialIcon name="close" size={20} /></button>
        </li>)}</ul>
        <div className="flex flex-wrap gap-2">
          {!original && siblings.map(s => <ActionButton key={s.id} variant="secondary" size="sm" onClick={() => { update({ childId: s.id }); heading.current?.scrollIntoView({ block: 'start' }) }}>Add {s.firstName}</ActionButton>)}
          <ActionButton size="sm" className="ml-auto" onClick={() => {
            navigate(draftPath({ ...draft, review: true }))
            window.scrollTo(0, 0)
          }}>Review request</ActionButton>
        </div>
      </section>}
    </>
  }
  return <ParentShell activePath={PARENT_COURSES_PATH} onNavigate={navigate} screenTitle={draft.review ? 'Review request' : original ? 'Reschedule' : 'Book Sessions'}
    onBack={() => goBack(draft.review ? draftPath({ ...draft, review: false }) : PARENT_BOOKINGS_PATH)}>
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-10 pt-5">{body()}</div>
  </ParentShell>
}
