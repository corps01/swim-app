import { useStudentWords } from '../../../contexts/useStudentWords'
import { SkeletonCards } from '../../../components/ui/LoadingSkeleton'
import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { ActionButton as Button } from '../../../components/ui/ActionButton'
import { InstructorShell } from '../../../components/navigation/InstructorShell'
import { AlertMessage, EmptyState, Popup, SectionCard, StatusBadge } from '../../../components/ui'
import { useAppPath } from '../../../hooks/useAppPath'
import { useAuth } from '../../../hooks/useAuth'
import { assignCourseSlot } from '../../../lib/api/courseSlots'
import { instructorEditCoursePath, instructorSessionPath, instructorBackTarget, instructorCourseDetailPath, instructorSwimmerPath } from '../../../lib/appNavigation'
import { isCalendarDateKey } from '../../../lib/timeZone/calendar'
import { calendarDateLabel } from '../../../lib/instructorCalendar'
import { normalizeClock, formatTime12h, formatTimeRange12h, weekdayLong } from '../../../lib/courseSchedule'
import { formatAppError } from '../../../lib/errors'
import { inviteLinkForSlot } from '../../../lib/instructorInvite'
import { slotDayCells, useCourseSlotData } from './useCourseSlotData'

export function InstructorTimeSlotPage({ courseId, slotStart, onNavigate }: {
  courseId: string; slotStart: string; onNavigate: (path: string) => void
}) {
  const words = useStudentWords()
  const { user } = useAuth()
  const { goBack, search } = useAppPath()
  const { board, courseRow, loading, error, setError, reload, retry } = useCourseSlotData(courseId)
  const [busy, setBusy] = useState(false)
  const [selected, setSelected] = useState<Record<number, string>>({})
  const [notice, setNotice] = useState('')
  const [removing, setRemoving] = useState<{ childId: string; day: number } | null>(null)
  const params = new URLSearchParams(search)
  const selectedDay = Number(params.get('day'))
  const date = params.get('date') ?? ''
  const sessionStart = normalizeClock(params.get('sessionStart'))
  const back = instructorBackTarget(search, instructorCourseDetailPath(courseId, { tab: 'schedule' }))
  const suggestedChildId = params.get('child') ?? ''
  const slot = board?.slots.find(s => s.start === slotStart)
  const cells = board && slot ? slotDayCells(board, slot).filter(cell => selectedDay >= 1 && selectedDay <= 7 ? cell.day === selectedDay : true) : []

  async function place(child: string, day: number, time: string | null) {
    if (busy) return
    setBusy(true); setError(null); setNotice('')
    try {
      await assignCourseSlot(courseId, child, day, time)
      setSelected(current => ({ ...current, [day]: '' }))
      setRemoving(null)
      setNotice(time ? 'Recurring weekly assignment saved.' : 'Recurring weekly assignment removed.')
      try {
        await reload()
      } catch {
        retry()
      }
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setBusy(false)
    }
  }

  return <InstructorShell activeTab="courses" onNavigate={onNavigate} instructorName={user?.fullName ?? ''} wideContent screenTitle={`Session capacity & ${words.many}`} onBack={() => goBack(back)}>
    <div className="flex flex-col gap-4 bg-surface px-margin-screen pb-10 pt-5">
      {loading ? <SkeletonCards label="Loading Session" /> : error && !board ? <><AlertMessage>{error}</AlertMessage><Button onClick={retry}>Retry</Button></> : !board || !courseRow || !slot || !cells.length ? <EmptyState title="Session unavailable" description="It may belong to another instructor or its schedule has changed."/> : <>
        <SectionCard title={formatTimeRange12h(slot.start, slot.end)} icon="groups" description={`${board.courseName} · ${board.slotIntervalMinutes} minutes per full Session`}>
          <p className="text-sm text-slate-600">Weekly changes affect every occurrence of this weekday, including past rosters. Saved attendance stays on its original date.</p>
          {sessionStart && isCalendarDateKey(date) && cells.length === 1 && (
            <Button className="mt-3" disabled={busy} variant="secondary" onClick={() => onNavigate(
              instructorSessionPath(courseId, date, { slotStart: sessionStart, from: back })
            )}>Open roster · {calendarDateLabel(date, { weekday: 'short', month: 'short', day: 'numeric' })} · {formatTime12h(sessionStart)}</Button>
          )}
        </SectionCard>
        {error && <AlertMessage>{error}</AlertMessage>}
        {notice && <p role="status" className="text-sm text-sky-800">{notice}</p>}
        <div className="grid items-start gap-4 lg:grid-cols-2">{cells.map(cell => {
          const choices = board.swimmers.filter(s => !cell.swimmers.some(person => person.childId === s.childId))
          const selection = selected[cell.day] ?? (selectedDay === cell.day ? suggestedChildId : '')
          const student = choices.find(s => s.childId === selection)
          const previous = student?.assignments.find(a => a.dayOfWeek === cell.day)
          return <SectionCard key={cell.day} title={weekdayLong(cell.day)} icon="event" description={`${cell.capacity === 1 ? 'One-on-one' : 'Group Session'} · maximum ${cell.capacity}`}>
          {cell.remaining > 0 ? <StatusBadge tone="attention">{cell.remaining} of {cell.capacity} places open</StatusBadge> : <span className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">Full · {cell.capacity} of {cell.capacity}</span>}
          <ul className="mt-3 divide-y divide-slate-100">{cell.swimmers.map(s => <li key={s.childId} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <button type="button" onClick={() => onNavigate(instructorSwimmerPath(s.childId))} className="min-h-11 min-w-0 break-words text-left font-semibold text-sky-800">{s.firstName} {s.lastName}</button>
            {removing?.childId === s.childId && removing.day === cell.day ? <div className="w-full rounded-xl bg-slate-100 p-3" role="group" aria-label={`Confirm removing ${s.firstName}’s weekly assignment`}>
              <p className="mb-2 text-sm text-red-900">Remove {s.firstName}’s recurring {weekdayLong(cell.day)} time? The {words.one} stays enrolled in the Course.</p>
              <div className="flex flex-wrap gap-2"><Button variant="secondary" disabled={busy} onClick={() => setRemoving(null)}>Keep assignment</Button><Button disabled={busy} className="bg-red-700 hover:bg-red-800" onClick={() => void place(s.childId, cell.day, null)}>{busy ? 'Removing…' : 'Remove assignment'}</Button></div>
            </div> : <Button variant="secondary" className="px-3 text-red-700" disabled={busy} aria-label={`Remove ${s.firstName} ${s.lastName} from this time`} onClick={() => setRemoving({ childId: s.childId, day: cell.day })}>Remove</Button>}
          </li>)}</ul>
          {!cell.swimmers.length && <p className="mt-3 text-sm text-slate-600">No {words.many} assigned.</p>}
          {cell.remaining > 0 && choices.length > 0 ? (
            <form className="mt-3 flex flex-col gap-3" onSubmit={event => {
              event.preventDefault()
              if (student) void place(student.childId, cell.day, slot.start)
            }}>
              <label className="flex flex-col gap-2 text-sm font-semibold">Enrolled {words.one}
                <select disabled={busy} className="h-12 w-full rounded-lg border border-slate-300 bg-white px-3"
                  value={student?.childId ?? ''} onChange={event => setSelected(value => ({ ...value, [cell.day]: event.target.value }))}>
                  <option value="">Choose {words.one}</option>
                  {choices.map(s => <option key={s.childId} value={s.childId}>{s.firstName} {s.lastName}</option>)}
                </select>
              </label>
              {previous && <p className="text-sm text-slate-700">This replaces {student?.firstName}’s {weekdayLong(cell.day)} time at {formatTime12h(previous.slotStartTime)}.</p>}
              <Button type="submit" disabled={busy || !student}>{previous ? 'Move weekly time' : 'Assign weekly time'}</Button>
            </form>
          ) : <div className="mt-3 flex flex-col items-start gap-2 text-sm text-slate-600">{cell.remaining > 0
            ? <><p>No other enrolled {words.many} to assign.</p><Button variant="secondary" onClick={() => onNavigate(instructorCourseDetailPath(courseId, { tab: 'roster', from: 'courses' }))}>Add {words.one} to Course</Button></>
            : <><p>This weekly time is full. Remove an assignment, or add more times or places in the Course schedule.</p><Button variant="secondary" onClick={() => onNavigate(instructorEditCoursePath(courseId, { tab: 'schedule', from: 'courses' }))}>Open another time</Button></>}</div>}
        </SectionCard>
        })}</div>
        <Popup title="Share this Session time" trigger={open => <Button variant="secondary" onClick={open}>Share this Session time</Button>}>
          <p className="text-sm text-slate-600">Parents see aggregate remaining capacity before enrollment; other family details stay private.</p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center"><QRCodeSVG value={inviteLinkForSlot(courseRow.courseCode, slot.start)} size={128}/><p className="break-all text-sm text-slate-600">{inviteLinkForSlot(courseRow.courseCode, slot.start)}</p></div>
        </Popup>
      </>}
    </div>
  </InstructorShell>
}
