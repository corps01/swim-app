import { useStudentWords } from '../../../contexts/useStudentWords'
import { useLoaded } from '../../../hooks/useLoaded'
import type { FamilyRecord } from '../../../lib/api/families'
import { fetchParentCourseForms, formComplianceKey } from '../../../lib/api/forms'
import { instructorCourseDetailPath, instructorRequestsPath, instructorSwimmerPath } from '../../../lib/appNavigation'
import { formatDateOnlyForDisplay } from '../../../lib/dateOnly'
import { formatAppError } from '../../../lib/errors'
import { dialNumber } from '../../../lib/phone'
import { clockLabel, weekdayLabel, zoneLabel } from '../../../lib/scheduleText'
import { ageFromDateOfBirth } from '../../../lib/swimmers'
import { AlertMessage, MaterialIcon, SectionCard, StatusBadge } from '../../ui'
import { ActionButton } from '../../ui/ActionButton'
import { ActionLink } from '../../ui/ActionLink'

const courseStatus = { active: ['positive', 'Enrolled'], pending: ['attention', 'Pending'], inactive: ['neutral', 'Ended'] } as const

export function FamilyOverview({ family, onNavigate }: { family: FamilyRecord; onNavigate: (path: string) => void }) {
  const words = useStudentWords()
  const pairs = family.students.flatMap(student => student.courses.filter(course => course.status !== 'inactive').map(course => ({ childId: student.id, courseId: course.class_id })))
  const forms = useLoaded(family.id, () => fetchParentCourseForms(pairs))
  return <div className="grid min-w-0 gap-6">
    {family.pending > 0 && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-100 p-4">
      <p className="flex items-center gap-2 font-semibold"><MaterialIcon name="pending_actions" size={20} className="text-amber-700" />{family.pending === 1 ? '1 request to review' : `${family.pending} requests to review`}</p>
      <ActionButton onClick={() => onNavigate(instructorRequestsPath())}>Review requests</ActionButton>
    </div>}
    <SectionCard title="Contacts" icon="contact_phone">
      {!family.contacts.length ? <p className="text-sm text-slate-600">Contact details are shared while one of their {words.many} is enrolled.</p>
        : <ul className="flat-list">{family.contacts.map(contact => <li key={contact.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 break-words text-sm"><p className="text-base font-semibold text-slate-900">{contact.name ?? 'Parent'}</p>
            <p>{contact.phone ?? 'No phone'}</p>{contact.email && <p>{contact.email}</p>}
            {contact.given_on && <p className="text-slate-600">From a booking request on {formatDateOnlyForDisplay(contact.given_on.slice(0, 10))}</p>}</div>
          <div className="flex flex-wrap gap-2">
            {contact.phone && <ActionLink href={`tel:${dialNumber(contact.phone)}`} aria-label={`Call ${contact.name}`}><MaterialIcon name="call" size={18} />Call</ActionLink>}
            {contact.email && <ActionLink href={`mailto:${contact.email}`} aria-label={`Email ${contact.name}`}><MaterialIcon name="mail" size={18} />Email</ActionLink>}
          </div>
        </li>)}</ul>}
    </SectionCard>
    <SectionCard title={words.Many} icon="groups" count={family.students.length}>
      {forms.error ? <div className="mb-4 grid justify-items-start gap-2"><AlertMessage>{formatAppError(forms.error)}</AlertMessage><ActionButton variant="secondary" onClick={forms.reload}>Retry forms</ActionButton></div> : null}
      <ul className="flat-list">{family.students.map(student => {
        const name = `${student.first_name} ${student.last_name}`, age = student.date_of_birth ? ageFromDateOfBirth(student.date_of_birth) : null
        return <li key={student.id} className="grid min-w-0 gap-3">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 break-words"><h3 className="font-semibold text-slate-900">{name}</h3>{age != null && <p className="text-sm text-slate-600">{age} years old</p>}</div>
            {student.linked && <ActionButton variant="secondary" size="sm" aria-label={`${words.One} details: ${name}`} onClick={() => onNavigate(instructorSwimmerPath(student.id))}>{words.One} details</ActionButton>}
          </div>
          {!student.courses.length && <p className="text-sm text-slate-600">Not enrolled in your courses.</p>}
          {student.courses.length > 0 && <ul className="grid gap-3">{student.courses.map(course => {
            const seasonal = (forms.data?.get(formComplianceKey(student.id, course.class_id)) ?? []).filter(form => !form.isDailyBuds), signed = seasonal.filter(form => form.signed).length
            return <li key={course.enrollment_id} className="grid min-w-0 gap-1 text-sm">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2">
                <button type="button" className="min-h-11 min-w-0 break-words text-left font-semibold text-sky-800 underline underline-offset-4" onClick={() => onNavigate(instructorCourseDetailPath(course.class_id))}>{course.name}</button>
                <StatusBadge tone={courseStatus[course.status][0]}>{courseStatus[course.status][1]}</StatusBadge>
              </div>
              <p className="text-slate-600">{course.weekly.map(time => `${weekdayLabel(time.day)}s ${clockLabel(time.start)}`).join(', ') || (course.one_time ? 'One-time Sessions' : 'No weekly time')} · {zoneLabel(course.timezone)}</p>
              {seasonal.length > 0 && <button type="button" className="flex min-h-11 items-center gap-1.5 justify-self-start text-left font-semibold text-sky-800" onClick={() => onNavigate(instructorSwimmerPath(student.id, { tab: 'waivers' }))}>
                <MaterialIcon name={signed === seasonal.length ? 'task' : 'pending_actions'} size={18} className={signed === seasonal.length ? 'text-emerald-700' : 'text-amber-700'} />{signed} of {seasonal.length} forms signed</button>}
            </li>
          })}</ul>}
        </li>
      })}</ul>
    </SectionCard>
  </div>
}
