import { useStudentWords } from '../../contexts/useStudentWords'
import { useState } from 'react'
import { useLoaded } from '../../hooks/useLoaded'
import type { AudienceOptions } from '../../lib/api/messageAudiences'
import { fetchInstructorSessions } from '../../lib/api/schedule'
import { shiftCalendarDate } from '../../lib/instructorCalendar'
import { clockLabel, sessionDateLabel } from '../../lib/scheduleText'
import { Field, Input, MaterialIcon } from '../ui'
import { CheckboxField } from '../ui/CheckboxField'
import { SkeletonLine } from '../ui/LoadingSkeleton'
import { controlClass } from '../ui/styles'
import type { AudienceChoice, AudienceKind } from './audienceChoice'
import { LoadError } from './LoadError'

function Checklist({ label, items, chosen, onChange }: { label: string; items: { id: string; name: string; detail?: string }[]; chosen: string[]; onChange: (ids: string[]) => void }) {
  const [query, setQuery] = useState('')
  const shown = items.filter(item => `${item.name} ${item.detail ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()))
  if (!items.length) return <p className="text-sm text-slate-600">None yet.</p>
  return <fieldset className="min-w-0"><legend className="mb-1.5 text-label-md">{label}{chosen.length > 0 && ` · ${chosen.length} chosen`}</legend>
    {items.length > 8 && <Input type="search" inputMode="search" aria-label={`Search ${label.toLowerCase()}`} placeholder="Search" value={query} onChange={event => setQuery(event.target.value)}
      leadingIcon={<MaterialIcon name="search" size={20} />} className="mb-2" />}
    <div className="grid max-h-72 gap-x-6 overflow-y-auto sm:grid-cols-2">{shown.map(item => <CheckboxField key={item.id} checked={chosen.includes(item.id)}
      onChange={on => onChange(on ? [...chosen, item.id] : chosen.filter(id => id !== item.id))}>
      <span className="block break-words">{item.name}</span>{item.detail && <span className="block break-words text-xs text-slate-600">{item.detail}</span>}</CheckboxField>)}</div>
    {!shown.length && <p className="text-sm text-slate-600">No matches.</p>}
  </fieldset>
}

function SessionSelect({ courseId, value, onChange }: { courseId: string; value: string; onChange: (value: string) => void }) {
  const words = useStudentWords()
  const [today] = useState(() => new Date().toLocaleDateString('en-CA'))
  const { data, error, reload } = useLoaded(`${courseId}|${today}`, () => fetchInstructorSessions(shiftCalendarDate(today, -1), shiftCalendarDate(today, 30), courseId))
  if (error) return <LoadError error={error} retry={reload} />
  if (!data) return <p className="self-end pb-4"><SkeletonLine label="Loading Sessions" /></p>
  const rows = data.filter(row => row.students.length > 0).map(row => ({ id: `${row.base_date} ${row.base_start.slice(0, 5)}`,
    label: `${sessionDateLabel(row.date)} · ${clockLabel(row.start)} · ${words.count(row.students.length)}${row.cancelled ? ' · Cancelled' : ''}` }))
  if (!rows.length && !value) return <p className="self-end pb-3 text-sm text-slate-600">No Sessions with {words.many} in the next 30 days.</p>
  const [date, start] = value.split(' ')
  return <Field id="audience-session" label="Session"><select id="audience-session" className={controlClass} value={value} onChange={event => onChange(event.target.value)}>
    <option value="">Choose a Session</option>
    {value && !rows.some(row => row.id === value) && <option value={value}>{sessionDateLabel(date)} · {clockLabel(start)}</option>}
    {rows.map(row => <option key={row.id} value={row.id}>{row.label}</option>)}</select></Field>
}

const kinds: { id: AudienceKind; label: string }[] = [
  { id: 'families', label: 'All families' }, { id: 'courses', label: 'Courses' }, { id: 'session', label: 'One Session' },
  { id: 'location', label: 'A location' }, { id: 'selected', label: 'Chosen families' },
]
export function AudiencePicker({ options, choice, onChange }: { options: AudienceOptions; choice: AudienceChoice; onChange: (choice: AudienceChoice) => void }) {
  const set = (patch: Partial<AudienceChoice>) => onChange({ ...choice, ...patch })
  return <div className="grid min-w-0 gap-4">
    <Field id="audience-kind" label="Send to"><select id="audience-kind" className={controlClass} value={choice.kind} onChange={event => set({ kind: event.target.value as AudienceKind })}>
      {kinds.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></Field>
    {choice.kind === 'courses' && <Checklist label="Courses" items={options.courses} chosen={choice.courses} onChange={courses => set({ courses })} />}
    {choice.kind === 'selected' && <Checklist label="Families" chosen={choice.families} onChange={families => set({ families })}
      items={options.families.map(item => ({ id: item.id, name: item.name ?? 'Family', detail: item.students.join(', ') }))} />}
    {choice.kind === 'location' && <div className="grid gap-1.5"><Field id="audience-location" label="Location"><select id="audience-location" className={controlClass} value={choice.location} onChange={event => set({ location: event.target.value })}>
      <option value="">Choose a location</option>{options.locations.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
      <p className="text-sm text-slate-600">Families with a Session there in the next 30 days.</p></div>}
    {choice.kind === 'session' && <div className="grid min-w-0 gap-4 sm:grid-cols-2">
      <Field id="audience-course" label="Course"><select id="audience-course" className={controlClass} value={choice.course} onChange={event => set({ course: event.target.value, session: '' })}>
        <option value="">Choose a course</option>{options.courses.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
      {choice.course && <SessionSelect courseId={choice.course} value={choice.session} onChange={session => set({ session })} />}
    </div>}
  </div>
}
