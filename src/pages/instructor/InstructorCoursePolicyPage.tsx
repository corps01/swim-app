import { useStudentWords } from '../../contexts/useStudentWords'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { fetchInstructorCourse } from '../../lib/api/courses'
import { fetchCoursePolicy, saveCoursePolicy, type CoursePolicy, type OutcomeKind } from '../../lib/api/schedule'
import { instructorCourseDetailPath, matchInstructorCoursePolicyPath } from '../../lib/appNavigation'
import { hoursLabel, policyLines } from '../../lib/scheduleText'
import { AlertMessage, EmptyState, Field, Input, SectionCard } from '../../components/ui'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { controlClass } from '../../components/ui/styles'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { formatAppError } from '../../lib/errors'

type Case = 'on_time' | 'late' | 'no_show'
type Draft = { hours: string } & Record<Case, { kind: OutcomeKind; amount: string }>
const labels: Record<OutcomeKind, string> = { none: 'No charge or credit', credit: 'Credit', fee: 'Fee', refund: 'Refund', review: 'I’ll decide each time' }
const effects: Partial<Record<OutcomeKind, string>> = {
  credit: 'Recorded in the family’s billing. You take it off a later amount yourself.',
  fee: 'Added to the family’s balance. Nobody is charged automatically.',
  refund: 'Waits for you to send it. Payments made outside Deep Goal need your review.',
  review: 'You get a review item. Nothing changes until you act.',
}
const draftOf = (p: CoursePolicy): Draft => {
  const one = (kind: OutcomeKind, amount: number | null) => ({ kind, amount: amount == null ? '' : String(amount) })
  return { hours: String(p.cutoff_hours), on_time: one(p.on_time, p.on_time_amount), late: one(p.late, p.late_amount), no_show: one(p.no_show, p.no_show_amount) }
}
const priced = (kind: OutcomeKind) => kind === 'credit' || kind === 'fee' || kind === 'refund'
const validHours = (text: string) => /^\d+$/.test(text.trim()) && Number(text) <= 8760
const validAmount = (text: string) => /^\d+(\.\d{1,2})?$/.test(text.trim()) && Number(text) > 0 && Number(text) < 1e8

export default function InstructorCoursePolicyPage() {
  const words = useStudentWords()
  const { user } = useAuth(), { pathname, navigate, goBack } = useAppPath(), courseId = matchInstructorCoursePolicyPath(pathname) ?? ''
  const [course, setCourse] = useState<{ name: string } | null>(), [policy, setPolicy] = useState<CoursePolicy>(), [draft, setDraft] = useState<Draft>()
  const [error, setError] = useState(''), [attempt, setAttempt] = useState(0), [problem, setProblem] = useState(''), [saved, setSaved] = useState(''), [busy, setBusy] = useState(false), [checked, setChecked] = useState(false)
  const working = useRef(false), userId = user?.id
  useEffect(() => {
    let current = true
    const load = async () => {
      const found = await fetchInstructorCourse(courseId), mine = found?.instructor_id === userId ? found : null
      const value = mine && await fetchCoursePolicy(courseId)
      if (!current) return
      setError(''); setCourse(mine)
      if (value) { setPolicy(value); setDraft(draftOf(value)) }
    }
    load().catch(e => { if (current) setError(formatAppError(e)) })
    return () => { current = false }
  }, [courseId, userId, attempt])
  const edit = (change: Partial<Draft>) => { setDraft(d => d && { ...d, ...change }); setSaved(''); setProblem('') }

  /** The draft as the server would keep it. Unfinished amounts become 0 for the preview only. */
  const next = draft && policy && ((): CoursePolicy => {
    const hours = validHours(draft.hours) ? Number(draft.hours) : policy.cutoff_hours
    const amount = (c: Case) => priced(draft[c].kind) ? Number(draft[c].amount) || 0 : null
    return { ...policy, cutoff_hours: hours, on_time: draft.on_time.kind, on_time_amount: amount('on_time'), no_show: draft.no_show.kind, no_show_amount: amount('no_show'),
      // Without a deadline nothing can be late.
      ...(hours ? { late: draft.late.kind, late_amount: amount('late') } : { late: 'none', late_amount: null }) }
  })()
  const cases: Case[] = next?.cutoff_hours ? ['on_time', 'late', 'no_show'] : ['on_time', 'no_show']
  const changed = !!next && !!policy && JSON.stringify(next) !== JSON.stringify(policy)
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!draft || !next || working.current) return
    setChecked(true)
    if (!validHours(draft.hours) || cases.some(c => priced(draft[c].kind) && !validAmount(draft[c].amount))) {
      setProblem('Check the highlighted fields.')
      return
    }
    working.current = true; setBusy(true); setProblem(''); setSaved('')
    try {
      const value = await saveCoursePolicy(courseId, next)
      setPolicy(value); setDraft(draftOf(value)); setChecked(false)
      setSaved('Policy saved. It applies to bookings made from now on.')
    } catch (e) { setProblem(formatAppError(e)) } finally { working.current = false; setBusy(false) }
  }

  const back = () => goBack(instructorCourseDetailPath(courseId))
  const titles: Record<Case, string> = { on_time: next?.cutoff_hours ? `Cancelled at least ${hoursLabel(next.cutoff_hours)} before` : 'Cancelled before it starts',
    late: `Cancelled less than ${hoursLabel(next?.cutoff_hours ?? 0)} before`, no_show: 'Missed without cancelling' }
  return <InstructorShell activeTab="courses" onNavigate={navigate} instructorName={user?.fullName ?? ''} wideContent screenTitle="Cancellation policy" onBack={back}>
    <div className="flex flex-col gap-4 px-margin-screen pb-10 pt-5 text-slate-900">
      {error ? <div className="grid justify-items-start gap-2"><AlertMessage>{error}</AlertMessage><Button variant="secondary" onClick={() => { setError(''); setAttempt(n => n + 1) }}>Try again</Button></div>
        : course === null ? <EmptyState icon="event_busy" title="Course unavailable" description="It may belong to another account."/>
          : !course || !draft || !next || !policy ? <SkeletonRows label="Loading cancellation policy" count={4}/> : <>
            <h1 className="break-words text-2xl font-bold tracking-tight">{course.name}</h1>
            <form noValidate onSubmit={save} className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <div className="grid min-w-0 gap-5">
                <SectionCard title="Deadline" icon="schedule">
                  <Input label="Hours before the Session" type="number" min={0} max={8760} step={1} inputMode="numeric" className="max-w-xs" value={draft.hours} onChange={e => edit({ hours: e.target.value })}
                    error={(checked || draft.hours !== '') && !validHours(draft.hours) ? 'Enter 0 to 8760' : undefined}/>
                  <p className="mt-2 text-sm text-slate-600">{next.cutoff_hours ? 'After it, families can still cancel but can’t ask for another time.' : 'Families can cancel until the Session starts.'}</p>
                </SectionCard>
                {cases.map(c => <SectionCard key={c} title={titles[c]}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field id={`${c}-outcome`} label="What happens">
                      <select id={`${c}-outcome`} className={controlClass} value={draft[c].kind} onChange={e => edit({ [c]: { ...draft[c], kind: e.target.value as OutcomeKind } })}>
                        {(Object.keys(labels) as OutcomeKind[]).filter(k => k !== 'fee' || c !== 'on_time').map(k => <option key={k} value={k}>{labels[k]}</option>)}
                      </select>
                    </Field>
                    {priced(draft[c].kind) && <Input label={`Amount per Session (${policy.currency})`} type="number" min={0.01} step={0.01} value={draft[c].amount}
                      onChange={e => edit({ [c]: { ...draft[c], amount: e.target.value } })} error={checked && !validAmount(draft[c].amount) ? 'Enter an amount' : undefined}/>}
                  </div>
                  {effects[draft[c].kind] && <p className="mt-2 text-sm text-slate-600">{effects[draft[c].kind]}</p>}
                </SectionCard>)}
              </div>
              <aside className="grid min-w-0 gap-4 rounded-2xl bg-surface-container-low p-card-padding lg:sticky lg:top-24">
                <h2 className="font-bold">What families see</h2>
                <dl className="grid gap-3 text-sm" aria-live="polite">{policyLines(next).map(line => <div key={line.label}><dt className="text-slate-600">{line.label}</dt><dd className="font-semibold">{line.value}</dd></div>)}</dl>
                <p className="text-sm text-slate-600">Current bookings keep the policy they were made with. When you cancel, {words.many} get the on-time credit or refund and never a fee.</p>
                {problem && <AlertMessage>{problem}</AlertMessage>}
                {saved && <p role="status" className="text-sm font-semibold text-emerald-800">{saved}</p>}
                <Button type="submit" disabled={busy || !changed}>{busy ? 'Saving…' : 'Save for new bookings'}</Button>
              </aside>
            </form>
          </>}
    </div>
  </InstructorShell>
}
