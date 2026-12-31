import { useStudentWords } from '../../contexts/useStudentWords'
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ChangeSummary } from '../../components/instructor/calendar/ChangeSummary'
import { SessionDateChangeDialog } from '../../components/instructor/calendar/SessionDateChangeDialog'
import { SessionOpenings } from '../../components/instructor/calendar/SessionOpenings'
import { WeeklyTimes } from '../../components/instructor/calendar/WeeklyTimes'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { AlertMessage, EmptyState, Field, Input, MaterialIcon, Popup, SectionCard } from '../../components/ui'
import { ActionButton } from '../../components/ui/ActionButton'
import { SkeletonCards, SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { controlClass } from '../../components/ui/styles'
import { WorkspaceTabs } from '../../components/ui/WorkspaceTabs'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { useCalendarQuery } from '../../hooks/useCalendarQuery'
import { useInstructorSwimmers } from '../../hooks/useInstructorSwimmers'
import { fetchInstructorCourses, type InstructorCourse } from '../../lib/api/courses'
import { fetchSlotAssignments } from '../../lib/api/courseSlots'
import { fetchInstructorCalendar, fetchLocationNames } from '../../lib/api/instructorCalendar'
import { fetchInstructorSessions, moveSession, previewScheduleChange, submitScheduleChange, type InstructorSession, type MovePreview, type ScheduleItem, type ScheduleKind, type SchedulePreview, type SessionCard, type SessionKey } from '../../lib/api/schedule'
import { fetchInstructorSession } from '../../lib/api/sessionCompletion'
import { INSTRUCTOR_HOME_PATH, INSTRUCTOR_SCHEDULE_CHANGE_PATH, instructorCourseDetailPath, isKnownInstructorPath } from '../../lib/appNavigation'
import { cn } from '../../lib/cn'
import { formatAppError } from '../../lib/errors'
import { shiftCalendarDate, type CalendarSession } from '../../lib/instructorCalendar'
import { clockLabel, problemText, sessionDateLabel, weekdayLabel, whenLabel, zoneLabel } from '../../lib/scheduleText'
import { exactRosterPath } from '../../lib/sessionRoster'
import { formatCalendarDateKey, isoWeekdayFromDateKey } from '../../lib/timeZone/calendar'
import { getDeviceTimeZone } from '../../lib/timeZone/device'

type Scope = 'one' | 'week' | 'block'
type Patch = Record<string, string | undefined>
interface Done { title: string; detail: string; date?: string; roster?: string }
interface ScreenProps { params: URLSearchParams; courses: InstructorCourse[]; set: (patch: Patch) => void; acted: boolean; onDone: (done: Done) => void; onCancel: () => void }

const listNames = (names: string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
const lineClass = 'flex items-start gap-2 text-sm text-slate-700'

function Retry({ error, onRetry }: { error: string; onRetry: () => void }) {
  return <div className="flex flex-col items-start gap-2"><AlertMessage>{error}</AlertMessage><ActionButton variant="secondary" onClick={onRetry}>Try again</ActionButton></div>
}

/** The step before saving. Nothing has changed while this is on screen. */
function Review({ focus, summary, facts, problems, warning, note, confirm, keep = 'Keep as it is', busy, error, onConfirm, onCancel, children }: {
  focus: boolean; summary: ReactNode; facts: { icon: string; text: ReactNode }[]; problems: string[]; warning?: string; note?: ReactNode
  confirm: string; keep?: string; busy: boolean; error: string; onConfirm: () => void; onCancel: () => void; children?: ReactNode
}) {
  const heading = useRef<HTMLHeadingElement>(null), id = useId()
  useEffect(() => { if (focus) { heading.current?.scrollIntoView({ block: 'center' }); heading.current?.focus({ preventScroll: true }) } }, [focus])
  return <section aria-labelledby={id} className="grid gap-4 rounded-2xl bg-surface-container-low p-card-padding">
    <h2 id={id} ref={heading} tabIndex={-1} className="text-lg font-bold text-slate-900 outline-none">Review the change</h2>
    {summary}
    <ul className="grid gap-2">{facts.map((fact, i) => <li key={i} className={lineClass}><MaterialIcon name={fact.icon} size={20} className="shrink-0 text-slate-500"/><span className="min-w-0 break-words">{fact.text}</span></li>)}</ul>
    {warning && <p className={lineClass}><MaterialIcon name="warning" size={20} className="shrink-0 text-amber-700"/><span>{warning}</span></p>}
    {problems.length > 0 && <AlertMessage><p className="font-semibold">This can’t be saved. The schedule is unchanged.</p><ul>{problems.map(p => <li key={p}>{p}</li>)}</ul></AlertMessage>}
    {children}
    {error && <AlertMessage>{error} The change isn’t confirmed. Trying again can’t save it twice.</AlertMessage>}
    {!problems.length && note}
    <div className="flex flex-wrap gap-2">
      <ActionButton variant="secondary" className="flex-1 sm:flex-none" disabled={busy} onClick={onCancel}>{keep}</ActionButton>
      {!problems.length && <ActionButton className="flex-1 sm:flex-none" disabled={busy} onClick={onConfirm}>{busy ? 'Saving…' : confirm}</ActionButton>}
    </div>
  </section>
}

// ---------------------------------------------------------------- the whole Session
function MoveSession({ params, set, acted, onDone, onCancel, session }: ScreenProps & { session: InstructorSession }) {
  const words = useStudentWords()
  const { user } = useAuth(), { navigate } = useAppPath(), id = useId()
  const key: SessionKey = { classId: session.class_id, baseDate: session.base_date, baseStart: session.base_start }
  const to = { date: params.get('toDate') ?? '', start: params.get('toStart') ?? '', place: params.get('toLocationId') ?? '' }
  const [date, setDate] = useState(to.date || session.date), [start, setStart] = useState(to.start || session.start), [place, setPlace] = useState(to.place), [note, setNote] = useState(session.note ?? '')
  const loadPlaces = useCallback(() => fetchLocationNames(user?.id ?? ''), [user?.id])
  const places = useCalendarQuery(user?.id ?? '', loadPlaces)
  const ready = Boolean(to.date && to.start), edited = date !== to.date || start !== to.start || place !== to.place
  const { classId, baseDate, baseStart } = key
  const load = useCallback(() => moveSession({ classId, baseDate, baseStart }, { date: to.date, start: to.start, locationId: to.place || null }, true), [classId, baseDate, baseStart, to.date, to.start, to.place])
  const previewKey = ready ? `${to.date}:${to.start}:${to.place}` : '', preview = useCalendarQuery(previewKey, load)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [refused, setRefused] = useState<MovePreview | null>(null)
  const [day, setDay] = useState<CalendarSession | null>(null), [dayBusy, setDayBusy] = useState(false), [dayError, setDayError] = useState('')
  const [now] = useState(() => Date.now()), today = formatCalendarDateKey(new Date(now), session.timezone)
  const movable = !session.cancelled && Date.parse(session.starts_at) > now
  const same = date === session.date && start === session.start && (!place || place === session.facility_id)
  const result = refused ?? preview.data, names = session.students.map(s => s.first_name)

  async function confirm() {
    if (busy || !result) return
    setBusy(true); setError('')
    try {
      const saved = await moveSession(key, { date: to.date, start: to.start, locationId: to.place || null, note: note.trim() || undefined }, false)
      if (saved.status === 'moved') onDone({ title: 'Session moved', detail: `${session.course} is now ${whenLabel(saved.after)} at ${saved.after.location ?? 'its usual location'}.${saved.students.length ? ` ${saved.students.length === 1 ? 'The family was' : 'Families were'} notified.` : ''}`,
        date: saved.after.date, roster: session.students.length ? exactRosterPath(session, params.get('returnTo') ?? undefined) : undefined })
      else setRefused(saved)
    } catch (err) { setError(formatAppError(err)) } finally { setBusy(false) }
  }
  async function openDay() {
    if (dayBusy) return
    setDayBusy(true); setDayError('')
    try {
      const found = (await fetchInstructorCalendar(user?.id ?? '', session.date, session.date, session.class_id)).sessions.find(s => s.baseDate === session.base_date && s.baseStart === session.base_start)
      if (found) setDay(found)
      else setDayError('This Session changed. Go back to the Calendar and open it again.')
    } catch (err) { setDayError(formatAppError(err)) } finally { setDayBusy(false) }
  }

  return <>
    {movable ? <form className="grid gap-4" onSubmit={event => { event.preventDefault(); if (same) return; setRefused(null); setError(''); set({ toDate: date, toStart: start, toLocationId: place || undefined }) }}>
      <p className="text-sm text-slate-700">{names.length ? `Moves this one Session for everyone in it: ${listNames(names)}.` : `Moves this one Session. No ${words.many} are booked.`} Other weeks stay the same.</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <Input id={`${id}-date`} type="date" label="New date" min={today} required value={date} onChange={event => setDate(event.target.value)}/>
        <Input id={`${id}-time`} type="time" label={`New start time (${zoneLabel(session.timezone, session.starts_at)})`} step={60} required value={start} onChange={event => setStart(event.target.value.slice(0, 5))}/>
        <Field id={`${id}-place`} label="Location"><select id={`${id}-place`} value={place} onChange={event => setPlace(event.target.value)} className={controlClass}>
          <option value="">Keep {session.place || 'the current location'}</option>{(places.data ?? []).filter(p => p.id !== session.facility_id).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></Field>
      </div>
      {places.error && <Retry error={`Saved locations could not load. ${places.error}`} onRetry={() => places.invalidate(() => true)}/>}
      {(!ready || edited) && <ActionButton type="submit" variant={ready ? 'secondary' : 'primary'} className="w-full sm:w-auto sm:justify-self-start" disabled={same || !date || !start}>{same ? 'Choose a new time or location' : 'Review the move'}</ActionButton>}
    </form> : <AlertMessage>{session.cancelled ? 'This Session is cancelled. Restore the day before moving it.' : 'This Session already started, so it can’t be moved.'}</AlertMessage>}
    {movable && ready && !edited && (preview.error ? <Retry error={preview.error} onRetry={() => preview.invalidate(k => k === previewKey)}/> : !result ? <SkeletonRows label="Checking the move" count={2}/> : <Review key={previewKey} focus={acted}
      summary={<ChangeSummary before={result.before} after={result.after}/>}
      facts={[
        { icon: 'groups', text: result.students.length ? `${words.count(result.students.length)} affected: ${listNames(result.students.map(s => s.name))}` : `No ${words.many} are affected.` },
        ...(result.capacity == null ? [] : [{ icon: 'event_seat', text: `${result.students.length} of ${result.capacity} places used` }]),
        ...(result.students.length ? [{ icon: 'notifications', text: 'Their families get a notice with the new time and location.' }] : []),
      ]}
      warning={result.warnings.length ? `You already teach ${listNames(result.warnings.map(w => w.course))} at that time.` : undefined}
      problems={result.problems.map(p => p.student ? p.reason === 'overlap' ? `${p.student} has ${p.course ?? 'another Session'} at that time.` : `${p.student} already has a ${session.course} Session that day.` : problemText(p.reason))}
      note={<Input id={`${id}-note`} label="Note for families (optional)" maxLength={500} value={note} disabled={busy} onChange={event => setNote(event.target.value)}/>}
      confirm={result.students.length ? `Move Session for ${words.count(result.students.length)}` : 'Move this Session'} busy={busy} error={error} onConfirm={() => void confirm()} onCancel={onCancel}/>)}
    <SectionCard title={`Every ${session.course} Session on ${sessionDateLabel(session.date)}`} icon="event_busy">
      <ActionButton variant="secondary" disabled={dayBusy} onClick={() => void openDay()}>{dayBusy ? 'Opening…' : session.cancelled ? 'Edit or restore the day' : 'Cancel the day or change its hours'}</ActionButton>
      {dayError && <AlertMessage className="mt-2">{dayError}</AlertMessage>}
    </SectionCard>
    {day && <SessionDateChangeDialog session={day} onClose={() => setDay(null)} onSaved={() => { setDay(null); const back = params.get('returnTo'); navigate(back && isKnownInstructorPath(back.split('?')[0]) ? back : `${INSTRUCTOR_HOME_PATH}?date=${session.date}`) }}/>}
  </>
}

// ---------------------------------------------------------------- one student
interface StudentPreview extends SchedulePreview { room?: { capacity: number | null; booked: number; open: number | null } }

function StudentChange({ params, courses, set, acted, onDone, onCancel, session }: ScreenProps & { session: InstructorSession | null }) {
  const words = useStudentWords()
  const { navigate } = useAppPath(), id = useId(), moving = Boolean(session)
  const roster = useInstructorSwimmers(undefined, !moving)
  const people = session ? session.students.map(s => ({ id: s.id, name: `${s.first_name} ${s.last_name}`.trim() }))
    : [...new Map(roster.swimmers.map(s => [s.childId, { id: s.childId, name: `${s.firstName} ${s.lastName}`.trim() }])).values()].sort((a, b) => a.name.localeCompare(b.name))
  const childId = `${people.some(p => p.id === params.get('childId')) ? params.get('childId') : people.length === 1 && moving ? people[0].id : ''}`
  const name = people.find(p => p.id === childId)?.name ?? '', first = name.split(' ')[0]
  const open = courses.filter(c => c.status === 'open' || c.id === session?.class_id)
  const course = open.find(c => c.id === (params.get('toCourseId') ?? params.get('courseId'))) ?? open[0]
  const scopeParam = params.get('scope'), scope: Scope = scopeParam === 'week' || (scopeParam === 'block' && !moving) ? scopeParam : 'one'
  const [now] = useState(() => new Date()), today = formatCalendarDateKey(now, course?.timezone ?? getDeviceTimeZone())

  // A student can move every week only from their own weekly time.
  const heldCourse = session?.class_id ?? ''
  const loadWeekly = useCallback(() => fetchSlotAssignments([heldCourse], [childId]).then(all => [...all.values()].flat()), [heldCourse, childId])
  const weekly = useCalendarQuery(session && childId ? childId : '', loadWeekly)
  const usual = session && weekly.data?.find(a => a.dayOfWeek === isoWeekdayFromDateKey(session.base_date) && a.slotStartTime === session.base_start)
  const scopes: { id: Scope; label: string; detail: string }[] = moving
    ? [{ id: 'one', label: 'This Session only', detail: session ? `${sessionDateLabel(session.date)}. Other weeks stay the same.` : '' }, ...(usual ? [{ id: 'week' as const, label: 'Every week', detail: `Every ${weekdayLabel(usual.dayOfWeek)} from now on.` }] : [])]
    : [{ id: 'one', label: 'One Session', detail: 'A single date.' }, { id: 'week', label: 'Every week', detail: 'A lasting weekly time.' }, { id: 'block', label: 'Block of weeks', detail: 'The same time until a date you choose.' }]

  const given = params.get('session'), givenStart = params.get('start')
  const date = params.get('toDate') ?? (moving ? null : given), start = params.get('toStart') ?? (moving ? null : givenStart)
  const day = Number(params.get('day')) || (scope !== 'one' && !moving && given && !params.get('toStart') ? isoWeekdayFromDateKey(given) : 0)
  const from = [params.get('from') ?? (scope === 'block' && given ? given : session?.date ?? today), today].sort()[1]
  const until = params.get('until') || shiftCalendarDate(from, 27), skip = params.get('skip')?.split(',').filter(Boolean) ?? []
  const whole = Boolean(course && !course.slot_interval_minutes && scope === 'week')

  const origin = session && { from_class: session.class_id, from_start: session.base_start }
  const item: ScheduleItem | null = !childId || !course || !start || whole ? null
    : scope === 'one' ? (date ? { child: childId, class: course.id, date, start, ...(origin && { ...origin, from_date: session.base_date }) } : null)
      : !day ? null : scope === 'week' ? { child: childId, class: course.id, day, start, ...(origin && { ...origin, from_day: isoWeekdayFromDateKey(session.base_date) }) }
        : until < from ? null : { child: childId, class: course.id, day, start, from, until, ...(skip.length && { skip }) }
  const kind: ScheduleKind = moving ? 'reschedule' : scope === 'one' ? 'one_time' : scope === 'week' ? 'weekly' : 'block'
  const signature = `${item ? JSON.stringify([kind, item]) : ''}`
  const load = useCallback(async (): Promise<StudentPreview> => {
    const [kindNow, wanted] = JSON.parse(signature) as [ScheduleKind, ScheduleItem]
    const result = await previewScheduleChange(kindNow, [wanted])
    const after = result.items.length === 1 ? result.items[0].after : undefined
    if (!after || !('base_date' in after)) return result
    const row = (await fetchInstructorSessions(after.date, after.date, wanted.class)).find(s => s.base_date === after.base_date && s.base_start === after.base_start)
    return { ...result, room: row && { capacity: row.capacity, booked: row.students.length, open: row.open } }
  }, [signature])
  const preview = useCalendarQuery(signature, load)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [refused, setRefused] = useState<{ for: string; result: StudentPreview } | null>(null)
  // The same submission keeps its id, so trying again after a lost connection cannot book twice.
  const keys = useRef(new Map<string, string>())
  const result = refused?.for === signature ? refused.result : preview.data

  function choose(patch: Patch) { setError(''); set(patch) }
  const cleared: Patch = { toDate: undefined, toStart: undefined, day: undefined, skip: undefined, ...(moving ? {} : { session: undefined, start: undefined }) }
  async function confirm() {
    if (busy || !item || !result) return
    setBusy(true); setError('')
    const key = keys.current.get(signature) ?? crypto.randomUUID()
    keys.current.set(signature, key)
    try {
      const saved = await submitScheduleChange({ key, kind, items: [item] })
      if (saved.status === 'conflict' && 'problems' in saved) { setRefused({ for: signature, result: { items: saved.items, problems: saved.problems } }); return }
      const after = result.items[0]?.after, count = result.items.length, dated = after && 'date' in after ? after as SessionCard : null
      onDone({ title: moving ? `${first} was moved` : `${first} is booked`, date: dated?.date,
        detail: `${after?.course ?? course?.name}: ${count > 1 ? `${count} Sessions, from ${whenLabel(after)}` : after ? whenLabel(after) : ''}. The family was notified.`,
        roster: dated ? exactRosterPath(dated, params.get('returnTo') ?? undefined) : undefined })
    } catch (err) { setError(formatAppError(err)) } finally { setBusy(false) }
  }

  if (!moving && roster.loading) return <SkeletonCards label={`Loading ${words.many}`} count={1}/>
  if (!moving && roster.error) return <Retry error={roster.error} onRetry={() => void roster.refresh()}/>
  if (!people.length) return <EmptyState icon="groups" title={moving ? `No ${words.many} in this Session` : `No linked ${words.many}`} description={moving ? undefined : `Families join with a Course code. Then you can book for their ${words.many} here.`}/>
  if (!course) return <EmptyState icon="menu_book" title="No open Courses" description={`Open a Course for enrollment to book ${words.many}.`}/>

  const block = scope === 'block' && result, bad = result ? result.problems.map(p => ({ ...p, when: result.items[p.item]?.after })) : []
  const badDates = bad.flatMap(p => p.when && 'base_date' in p.when ? [p.when.base_date] : [])
  const others = session ? session.students.filter(s => s.id !== childId).map(s => s.first_name) : []
  return <>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field id={`${id}-student`} label={words.One}><select id={`${id}-student`} value={childId} onChange={event => choose({ childId: event.target.value || undefined })} className={controlClass}>
        {!childId && <option value="">Choose {words.one}</option>}{people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select></Field>
      <Field id={`${id}-course`} label={moving ? 'Move to' : 'Course'}><select id={`${id}-course`} value={course.id} onChange={event => choose({ ...cleared, toCourseId: event.target.value })} className={controlClass}>
        {open.map(c => <option key={c.id} value={c.id}>{c.name}{c.location ? ` · ${c.location}` : ''}</option>)}
      </select></Field>
    </div>
    {childId && <fieldset><legend className="mb-2 text-label-md text-on-surface">How often</legend>
      <div className={cn('grid gap-2', scopes.length > 2 ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>{scopes.map(s => <label key={s.id} className={cn('flex min-h-11 cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm focus-within:outline focus-within:outline-2 focus-within:outline-primary', scope === s.id ? 'border-primary bg-surface-container-low' : 'border-control-border')}>
        <input type="radio" name={`${id}-scope`} checked={scope === s.id} onChange={() => choose({ scope: s.id === 'one' ? undefined : s.id, toDate: undefined, day: undefined, skip: undefined, ...(moving ? { toStart: undefined } : {}) })} className="mt-1 size-4 shrink-0 accent-primary"/>
        <span className="min-w-0"><span className="block font-semibold text-slate-900">{s.label}</span><span className="block text-xs text-slate-600">{s.detail}</span></span>
      </label>)}</div>
      {weekly.error && moving && <p className="mt-2 text-sm text-slate-600">The weekly time could not load, so only this Session can move. <button type="button" className="min-h-11 font-semibold text-action underline" onClick={() => weekly.invalidate(() => true)}>Try again</button></p>}
    </fieldset>}
    {!childId ? null : whole ? <EmptyState icon="groups" title="Everyone attends the whole Session" description={`Enroll ${first} in ${course.name} to attend every week.`}
      action={<ActionButton onClick={() => navigate(instructorCourseDetailPath(course.id, { tab: 'roster', from: 'courses' }))}>Open Course {words.many}</ActionButton>}/> : <>
      {scope === 'block' && <div className="grid gap-4 sm:grid-cols-2">
        <Input id={`${id}-from`} type="date" label="From" min={today} value={from} onChange={event => { if (event.target.value >= today) choose({ from: event.target.value, skip: undefined }) }}/>
        <Input id={`${id}-until`} type="date" label="Until" min={from} value={until} onChange={event => { if (event.target.value >= from) choose({ until: event.target.value, skip: undefined }) }}/>
      </div>}
      {item ? <>
        {preview.error ? <Retry error={preview.error} onRetry={() => preview.invalidate(k => k === signature)}/> : !result ? <SkeletonRows label="Checking the change" count={2}/> : <Review key={signature} focus={acted}
          summary={result.items.length > 1 || block ? <div className="text-sm text-slate-700"><p className="font-bold text-slate-900">{course.name}</p><p>{result.items.length} Sessions · {weekdayLabel(day)}s · {clockLabel(start!)}</p>
            {result.items[0] && <p>{sessionDateLabel((result.items[0].after as SessionCard)?.date ?? from)} to {sessionDateLabel((result.items.at(-1)!.after as SessionCard)?.date ?? until)}{result.items[0].after?.location ? ` · ${result.items[0].after.location}` : ''}</p>}
            {skip.length > 0 && <p>Skipping {listNames(skip.map(sessionDateLabel))}</p>}
            {result.items.length > 1 && <Popup title={`${result.items.length} Sessions`} trigger={show => <ActionButton variant="secondary" className="mt-2" onClick={show}>View all dates</ActionButton>}>
              <ul className="divide-y divide-slate-200">{result.items.map((entry, n) => { const why = result.problems.find(p => p.item === n); return <li key={n} className="py-2 text-sm">{entry.after ? whenLabel(entry.after) : ''}{why && <span className="block text-red-700">{why.message ?? problemText(why.reason)}</span>}</li> })}</ul>
            </Popup>}</div>
            : result.items[0]?.after ? <div className="grid gap-1">{!moving && <p className="text-sm font-bold text-slate-900">{result.items[0].course}</p>}<ChangeSummary before={result.items[0].before} after={result.items[0].after}/></div> : null}
          facts={[
            { icon: 'person', text: moving ? `Only ${name} moves${scope === 'week' ? ', every week from now on' : ', only this once'}.${others.length ? ` ${listNames(others)} ${others.length === 1 ? 'stays' : 'stay'}.` : ''}` : scope === 'week' ? `${name}, every week from now on` : name },
            ...(result.room?.capacity != null ? [{ icon: 'event_seat', text: `${result.room.booked} of ${result.room.capacity} places booked now, ${result.room.open ?? 0} open` }] : []),
            { icon: 'notifications', text: `${first}’s family gets a notice. This makes no charge, credit or refund.` },
          ]}
          problems={bad.map(p => `${result.items.length > 1 && p.when ? `${whenLabel(p.when)}: ` : ''}${p.message ?? problemText(p.reason)}`)}
          confirm={moving ? (scope === 'week' ? `Move ${first} every week` : `Move ${first} only`) : scope === 'week' ? `Book ${first} every ${weekdayLabel(day)}` : scope === 'block' ? `Book ${result.items.length} Sessions for ${first}` : `Book ${first} for this Session`}
          keep={moving ? undefined : 'Don’t book'} busy={busy} error={error} onConfirm={() => void confirm()} onCancel={onCancel}>
          {block && badDates.length > 0 && badDates.length < result.items.length && <ActionButton variant="secondary" className="justify-self-start" onClick={() => choose({ skip: [...skip, ...badDates].join(',') })}>Skip {badDates.length} unavailable {badDates.length === 1 ? 'date' : 'dates'}</ActionButton>}
        </Review>}
        <ActionButton variant="secondary" className="self-start justify-self-start" disabled={busy} onClick={() => choose({ ...cleared, toCourseId: course.id })}>Choose another time</ActionButton>
      </> : scope === 'one' ? <SessionOpenings courseId={course.id} childId={childId} from={from} today={today} onFrom={value => choose({ from: value })}
        moving={session ? { classId: session.class_id, baseDate: session.base_date, baseStart: session.base_start, date: session.date } : undefined} onSelect={o => choose({ toDate: o.base_date, toStart: o.base_start })}/>
        : <WeeklyTimes key={course.id} course={course} today={today} showOpen={scope === 'week'} onSelect={(d, s) => choose({ day: String(d), toStart: s })}/>}
    </>}
  </>
}

export default function InstructorScheduleChangePage() {
  const words = useStudentWords()
  const { user } = useAuth(), { search, navigate, replace, goBack } = useAppPath()
  const params = new URLSearchParams(search), modeParam = params.get('mode'), mode = modeParam === 'book' || modeParam === 'student' ? modeParam : 'session'
  const courseId = `${params.get('courseId') ?? ''}`, baseDate = `${params.get('session') ?? ''}`, baseStart = `${params.get('start') ?? ''}`
  const returnTo = params.get('returnTo'), back = returnTo && isKnownInstructorPath(returnTo.split('?')[0]) ? returnTo : INSTRUCTOR_HOME_PATH
  const [acted, setActed] = useState(false), [now] = useState(() => Date.now()), [done, setDone] = useState<Done | null>(null)
  const doneHeading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (done) { window.scrollTo(0, 0); doneHeading.current?.focus() } }, [done])
  const loadCourses = useCallback(() => fetchInstructorCourses(user?.id ?? ''), [user?.id]), courses = useCalendarQuery(user?.id ?? '', loadCourses)
  const sessionKey = mode !== 'book' && courseId && baseDate && baseStart ? `${courseId}:${baseDate}:${baseStart}` : ''
  const loadSession = useCallback(() => fetchInstructorSession(courseId, baseDate, baseStart), [courseId, baseDate, baseStart])
  const current = useCalendarQuery(sessionKey, loadSession), session = current.data

  const set = (patch: Patch) => {
    const next = new URLSearchParams(search)
    for (const [key, value] of Object.entries(patch)) { if (value) next.set(key, value); else next.delete(key) }
    setActed(true)
    replace(`${INSTRUCTOR_SCHEDULE_CHANGE_PATH}?${next}`)
  }
  const cancel = () => goBack(back)
  /** The calendar opens on the day the Session is now. */
  const calendar = () => {
    if (!done?.date || !back.startsWith(`${INSTRUCTOR_HOME_PATH}?`) && back !== INSTRUCTOR_HOME_PATH) return back
    const query = new URLSearchParams(back.split('?')[1]); query.set('date', done.date)
    return `${INSTRUCTOR_HOME_PATH}?${query}`
  }
  const screen: ScreenProps = { params, courses: courses.data ?? [], set, acted, onDone: setDone, onCancel: cancel }
  const missing = mode !== 'book' && !sessionKey, loading = courses.loading || (!missing && mode !== 'book' && current.loading), error = courses.error ?? current.error

  return <InstructorShell activeTab="agenda" onNavigate={navigate} instructorName={user?.fullName ?? 'Instructor'} screenTitle={mode === 'book' ? `Book ${words.one}` : 'Move a Session'} onBack={cancel}>
    <div className="flex flex-col gap-5 px-margin-screen pb-10 pt-5">
      {done ? <section role="status" className="grid justify-items-start gap-3 rounded-2xl bg-surface-container-low p-card-padding">
        <h2 ref={doneHeading} tabIndex={-1} className="flex items-center gap-2 text-lg font-bold text-slate-900 outline-none"><MaterialIcon name="check_circle" size={24} className="text-emerald-700"/>{done.title}</h2>
        <p className="text-sm text-slate-700">{done.detail}</p>
        <div className="flex flex-wrap gap-2"><ActionButton onClick={() => navigate(calendar())}>{back.split('?')[0] === INSTRUCTOR_HOME_PATH ? 'Back to Calendar' : 'Done'}</ActionButton>{done.roster && <ActionButton variant="secondary" onClick={() => navigate(done.roster!)}>Open roster</ActionButton>}</div>
      </section> : error ? <Retry error={error} onRetry={() => { courses.invalidate(() => true); current.invalidate(() => true) }}/>
        : loading ? <SkeletonCards label="Loading the Session" count={1}/>
          : mode === 'book' ? <StudentChange {...screen} session={null}/>
            : !session ? <EmptyState icon="event_busy" title="Session not found" description="It may have moved or left the schedule." action={<ActionButton onClick={() => navigate(INSTRUCTOR_HOME_PATH)}>Open Calendar</ActionButton>}/> : <>
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-slate-900">{session.course}</h2>
                <p className="text-sm text-slate-700">{sessionDateLabel(session.date)} · {clockLabel(session.start)} to {clockLabel(session.end)} {zoneLabel(session.timezone, session.starts_at)} · {session.place || 'Location not set'}</p>
              </div>
              {session.students.length > 0 && !session.cancelled && Date.parse(session.starts_at) > now && <WorkspaceTabs id="change-scope" label="Who moves" active={mode} className="grid-cols-2 sm:max-w-md"
                items={[{ id: 'session', label: 'Whole Session', icon: 'groups' }, { id: 'student', label: `One ${words.one}`, icon: 'person' }]}
                onSelect={next => set({ mode: next, toDate: undefined, toStart: undefined, toCourseId: undefined, toLocationId: undefined, scope: undefined, day: undefined, from: undefined })}/>}
              <div id="change-scope-panel" className="grid gap-5">
                {mode === 'student' && !session.cancelled && Date.parse(session.starts_at) > now ? <StudentChange {...screen} session={session}/> : <MoveSession key={sessionKey} {...screen} session={session}/>}
              </div>
            </>}
    </div>
  </InstructorShell>
}
