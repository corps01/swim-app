import { useStudentWords } from '../../contexts/useStudentWords'
import { useState } from 'react'
import type { SessionDeckSwimmer } from '../../lib/api/sessionDeck'
import type { DeckFitness } from '../../lib/api/budsClearance'
import type { InstructorSession, SessionOutcome } from '../../lib/api/schedule'
import { sessionId, type SessionCompletion } from '../../lib/api/sessionCompletion'
import type { AttendanceMark } from '../../lib/sessionAttendance'
import { useMinuteClock } from '../../hooks/useMinuteClock'
import { clockLabel, sessionDateLabel } from '../../lib/scheduleText'
import { formatCalendarDateKey } from '../../lib/timeZone/calendar'
import { getDeckClearanceState, type DeckClearanceStatus } from '../../utils/healthClearance'
import { DeckSwimmerCard } from '../../components/instructor/DeckSwimmerCard'
import { FamilyLink } from '../../components/instructor/FamilyLink'
import { NoShowControl } from '../../components/instructor/NoShowControl'
import { SessionComplete } from '../../components/instructor/SessionComplete'
import { AlertMessage, EmptyState, MaterialIcon, StatusBadge } from '../../components/ui'
import { ActionButton } from '../../components/ui/ActionButton'
import { cn } from '../../lib/cn'

export type DeckRosterFilter = 'all' | 'cleared' | 'alert' | 'missing'
/** One booked student and the exact Session they attend that day. */
export interface RosterStudent extends SessionDeckSwimmer { session: InstructorSession; oneTime: boolean }

interface DeckRosterProps {
  sessions: InstructorSession[]
  swimmers: RosterStudent[]
  pendingMarks: ReadonlySet<string>
  /** Marks that did not reach the server, by student. */
  failedMarks: Record<string, { mark: AttendanceMark; message: string }>
  marks: Record<string, AttendanceMark>
  outcomes: SessionOutcome[] | null
  completions: Map<string, SessionCompletion> | null
  fitnessByChild: Map<string, DeckFitness>
  formPendingByChild: Map<string, boolean>
  checksAvailable: boolean
  filter: DeckRosterFilter
  onFilter: (filter: DeckRosterFilter) => void
  onOpenSwimmer: (childId: string) => void
  onOpenSignedForm: (childId: string) => void
  onMarkAttendance: (childId: string, mark: AttendanceMark) => void
  onOutcome: (outcome: SessionOutcome, mark: AttendanceMark | null) => void
  onCompletion: (completion: SessionCompletion) => void
  onOpenSession: (session: InstructorSession) => void
  onLogProgress: (childId: string) => void
  onShare: () => void
}

function matches(filter: DeckRosterFilter, status: DeckClearanceStatus): boolean {
  if (filter === 'all') return true
  if (filter === 'cleared') return status === 'CLEARED'
  if (filter === 'alert') return status === 'BARRED' || status === 'CAUTION'
  return status === 'FORM_PENDING'
}

export function DeckRoster({
  sessions, swimmers, marks, pendingMarks, failedMarks, outcomes, completions, fitnessByChild, formPendingByChild, checksAvailable, filter,
  onFilter, onOpenSwimmer, onOpenSignedForm, onMarkAttendance, onOutcome, onCompletion, onOpenSession, onLogProgress, onShare,
}: DeckRosterProps) {
  const words = useStudentWords()
  const [correcting, setCorrecting] = useState<{ childId: string; mark: AttendanceMark } | null>(null)
  const now = useMinuteClock()
  const past = ({ session }: RosterStudent) => Date.parse(session.ends_at) <= now.getTime()
  const status = (swimmer: RosterStudent) => getDeckClearanceState(
    { formPending: formPendingByChild.get(swimmer.childId) ?? false, checksAvailable, past: past(swimmer) }, fitnessByChild.get(swimmer.childId) ?? null).status
  const filters: { id: DeckRosterFilter; label: string; dot?: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'cleared', label: 'Cleared', dot: 'bg-emerald-600' },
    { id: 'alert', label: 'Alerts', dot: 'bg-red-500' },
    { id: 'missing', label: 'Missing forms', dot: 'bg-amber-400' },
  ]
  const outcomeFor = (swimmer: RosterStudent) => outcomes?.find(row => row.kind === 'no_show' && row.child_id === swimmer.childId
    && row.base_date === swimmer.session.base_date && row.base_start === swimmer.session.base_start)

  if (swimmers.length === 0) return <EmptyState
    title={`No ${words.many} in this Session`}
    description="Check the Course schedule or invite a family to enroll."
    action={<ActionButton onClick={onShare} leadingIcon={<MaterialIcon name="ios_share" size={18} />}>Share invite</ActionButton>}
  />

  const visible = swimmers.filter(swimmer => matches(filter, status(swimmer)))
  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label={`Filter ${words.many}`} className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 md:grid-cols-4">
        {filters.map((item) => {
          const active = filter === item.id
          return (
            <button key={item.id} type="button" aria-pressed={active} onClick={() => onFilter(item.id)}
              className={cn(
                'inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary',
                active ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600 hover:text-slate-900',
              )}>
              {item.dot ? <span aria-hidden className={cn('size-2 rounded-full', item.dot)} /> : null}
              {item.label}
              <span className="font-normal text-slate-500">{swimmers.filter(swimmer => matches(item.id, status(swimmer))).length}</span>
            </button>
          )
        })}
      </div>

      {visible.length === 0 ? <EmptyState title={`No ${words.many} match this filter`}
        action={<ActionButton variant="secondary" onClick={() => onFilter('all')}>Show everyone</ActionButton>} /> : sessions.map(session => {
        const group = visible.filter(swimmer => swimmer.session === session), id = sessionId(session)
        if (!group.length) return null
        const opensOn = session.date > formatCalendarDateKey(now, session.timezone) ? sessionDateLabel(session.date) : undefined
        const heading = `${clockLabel(session.start)} – ${clockLabel(session.end)}`
        return <section key={id} aria-label={sessions.length > 1 ? heading : words.Many} className={sessions.length > 1 ? 'flat-section flex flex-col gap-4' : undefined}>
          {sessions.length > 1 && <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900">{heading}</h2>
              <ActionButton variant="ghost" aria-label={`Open the ${heading} Session`} onClick={() => onOpenSession(session)}>Open Session</ActionButton>
            </div>
            <SessionComplete compact session={session} completion={completions?.get(id)} onChange={onCompletion} />
          </>}
          <ul className="stagger flat-list">
            {group.map((swimmer) => {
              const { childId } = swimmer, name = `${swimmer.firstName} ${swimmer.lastName}`.trim(), outcome = outcomeFor(swimmer), failed = failedMarks[childId]
              const noShow = Boolean(outcome && !outcome.corrected_at)
              return <li key={childId} className="flex flex-col gap-3">
                {swimmer.oneTime && <StatusBadge tone="neutral" className="self-start">One-time Session</StatusBadge>}
                <DeckSwimmerCard
                  savingAttendance={pendingMarks.has(childId)}
                  swimmer={swimmer}
                  mark={marks[childId] ?? 'unmarked'}
                  formPending={formPendingByChild.get(childId) ?? false}
                  checksAvailable={checksAvailable}
                  past={past(swimmer)}
                  opensOn={opensOn}
                  fitness={fitnessByChild.get(childId) ?? null}
                  onOpenSwimmer={() => onOpenSwimmer(childId)}
                  onOpenSignedForm={fitnessByChild.get(childId)?.submissionId ? () => onOpenSignedForm(childId) : undefined}
                  onMarkAttendance={mark => noShow ? mark !== 'absent' && setCorrecting({ childId, mark }) : onMarkAttendance(childId, mark)}
                  onLogProgress={() => onLogProgress(childId)}
                />
                {failed && <div className="flex flex-col items-start gap-2">
                  <AlertMessage>Attendance was not saved. {failed.message}</AlertMessage>
                  <ActionButton variant="secondary" disabled={pendingMarks.has(childId)} onClick={() => onMarkAttendance(childId, failed.mark)}>
                    {pendingMarks.has(childId) ? 'Saving…' : failed.mark === 'unmarked' ? 'Clear again' : `Mark ${failed.mark} again`}
                  </ActionButton>
                </div>}
                {outcomes && <NoShowControl session={session} childId={childId} student={swimmer.firstName} mark={marks[childId] ?? 'unmarked'} outcome={outcome}
                  correctTo={correcting?.childId === childId ? correcting.mark : null} onCorrecting={mark => setCorrecting(mark ? { childId, mark } : null)} onSaved={onOutcome} />}
                {swimmer.parentId && <FamilyLink parentId={swimmer.parentId} name={swimmer.parentName} className="self-start" />}
                <span className="sr-only" role="status">{pendingMarks.has(childId) ? `Saving attendance for ${name}` : ''}</span>
              </li>
            })}
          </ul>
        </section>
      })}
    </div>
  )
}
