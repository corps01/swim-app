import { sessionQuestionLabel } from '../../../lib/sessionTerminology'
import { useMemo, useState } from 'react'
import type { SessionDeckSwimmer } from '../../../lib/api/sessionDeck'
import {
  AlertMessage,
  Badge,
  Button,
  EmptyState,
  MaterialIcon,
  ProfileAvatar,
  SectionCard,
  StatusBadge,
} from '../../../components/ui'
import { instructorCourseFormPath, instructorSubmissionPath, instructorSwimmerPath } from '../../../lib/appNavigation'
import { cn } from '../../../lib/cn'
import { fetchQuestionBank, saveFormTemplate } from '../../../lib/api/forms'
import { formatAppError } from '../../../lib/errors'
import { compareBankQuestions, formatAnswer, ISR_BUDS_CATEGORY } from '../../../lib/formQuestions'
import { calendarDayHeading } from '../../../lib/timeZone/calendar'
import { SkeletonRows } from '../../../components/ui/LoadingSkeleton'
import type { FormTemplateSummary } from '../../../types/questionnaire'
import type { ChildBudsEntry, CourseBudsDay } from '../../../types/questionnaire'

function formatSignedTime(iso: string, timeZone: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, { timeZone, hour: 'numeric', minute: '2-digit' }).format(date)
}

function BudsRow({
  swimmer,
  entry,
  timeZone,
  courseId,
  dateKey,
  selfPath,
  onNavigate,
}: {
  swimmer: SessionDeckSwimmer
  entry: ChildBudsEntry | null
  timeZone: string
  courseId: string
  dateKey: string | null
  selfPath: string
  onNavigate: (path: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const fullName = `${swimmer.firstName} ${swimmer.lastName}`
  const signedTime = entry ? formatSignedTime(entry.signedAt, timeZone) : ''

  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate(instructorSwimmerPath(swimmer.childId, { from: selfPath }))}
          className="flex min-w-0 items-center gap-3 text-left"
        >
          <ProfileAvatar firstName={swimmer.firstName} lastName={swimmer.lastName} size="sm" />
          <span className="min-w-0">
            <span className="block truncate font-semibold text-slate-900 hover:text-sky-700">{fullName}</span>
            <span className="block text-xs text-slate-500">
              {entry ? `Signed${signedTime ? ` ${signedTime}` : ''}` : 'No check-in for this date'}
            </span>
          </span>
        </button>
        <StatusBadge tone={entry ? 'positive' : 'attention'}>{entry ? 'Submitted' : 'Missing'}</StatusBadge>
      </div>

      {entry ? (
        <div className="mt-2 pl-11">
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((open) => !open)}
            className="-ml-2 inline-flex h-8 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-sky-700 hover:bg-slate-100"
          >
            {expanded ? 'Hide responses' : 'Show responses'}
            <MaterialIcon
              name="expand_more"
              size={18}
              className={cn('transition-transform duration-200', expanded && 'rotate-180')}
            />
          </button>
          {expanded ? (
            <div className="mt-2 flex flex-col gap-4 rounded-xl bg-slate-50 p-4">
              {entry.groups.length === 0 ? (
                <p className="text-sm text-slate-500">No answers were recorded.</p>
              ) : (
                entry.groups.map((group) => (
                  <section key={group.sectionId}>
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-sky-700">{group.label}</h4>
                    <dl className="mt-2 flex flex-col gap-2">
                      {group.answers.map((answer, index) => (
                        <div key={`${sessionQuestionLabel(answer.question_text)}-${index}`}>
                          <dt className="text-sm text-slate-600">{sessionQuestionLabel(answer.question_text)}</dt>
                          <dd className="whitespace-pre-wrap text-sm font-medium text-slate-900">
                            {formatAnswer(answer.input_type, answer.answer) || '—'}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                ))
              )}
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    instructorSubmissionPath(entry.submissionId, {
                      from: 'course',
                      courseId,
                      date: dateKey ?? undefined,
                    }),
                  )
                }
                className="inline-flex h-9 items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-sky-700 hover:bg-slate-50"
              >
                <MaterialIcon name="description" size={16} />
                Open signed form
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}

interface CourseDetailFormsPanelProps {
  courseId: string
  swimmers: SessionDeckSwimmer[]
  timeZone: string
  dateKey: string | null
  templates: FormTemplateSummary[]
  templatesLoading: boolean
  templatesError: string | null
  onRetryTemplates: () => void
  onFormsChanged: () => Promise<void>
  buds: CourseBudsDay | null
  budsLoading: boolean
  budsError: string | null
  selfPath: string
  onNavigate: (path: string) => void
  onDateChange: (dateKey: string) => void
}

export function CourseDetailFormsPanel({
  courseId,
  swimmers,
  timeZone,
  dateKey,
  templates,
  templatesLoading,
  templatesError,
  onRetryTemplates,
  onFormsChanged,
  buds,
  budsLoading,
  budsError,
  selfPath,
  onNavigate,
  onDateChange,
}: CourseDetailFormsPanelProps) {
  const [addingDaily, setAddingDaily] = useState(false)
  const [dailyError, setDailyError] = useState<string | null>(null)

  async function addDailyCheck() {
    if (addingDaily) return
    setAddingDaily(true)
    setDailyError(null)
    try {
      const questions = (await fetchQuestionBank()).filter((question) => question.category === ISR_BUDS_CATEGORY).sort(compareBankQuestions)
      if (questions.length === 0) throw new Error('The daily check questions are not available. Create a form instead.')
      await saveFormTemplate({
        templateId: null,
        title: 'Daily health check',
        description: 'Completed by families on each Session day.',
        isActive: true,
        logoPath: null,
        questions: questions.map((question) => ({ questionId: question.id, isRequired: question.requiredByDefault, displayLabel: question.questionText, placeholder: '', textareaRows: 4 })),
        courseLinks: [{ courseId, isMandatoryForEnrollment: false }],
      })
      await onFormsChanged()
    } catch (err) {
      setDailyError(formatAppError(err))
    } finally {
      setAddingDaily(false)
    }
  }

  const courseTemplates = useMemo(
    () => templates.filter((template) => template.courseIds.includes(courseId)),
    [courseId, templates],
  )
  const hasBudsForm = Boolean(buds && buds.templateIds.length > 0)
  const submittedCount = buds ? swimmers.filter((swimmer) => buds.entriesByChild.has(swimmer.childId)).length : 0
  const submittedPercent = swimmers.length === 0 ? 0 : Math.round((submittedCount / swimmers.length) * 100)

  return (
    <div className="flex flex-col gap-4">
      <SectionCard
        title="Forms for this course"
        icon="assignment"
        description="Manage the forms assigned to this course."
        action={
          <button
            type="button"
            onClick={() => onNavigate(instructorCourseFormPath(courseId))}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-white hover:bg-primary-hover"
          >
            <MaterialIcon name="add" size={18} />
            Create form
          </button>
        }
      >
        {templatesLoading ? (
          <SkeletonRows label="Loading questionnaires" count={2} />
        ) : templatesError ? (
          <div className="space-y-2"><AlertMessage>{templatesError}</AlertMessage><button type="button" className="min-h-11 rounded-lg px-3 text-sm font-semibold text-primary underline" onClick={onRetryTemplates}>Retry questionnaires</button></div>
        ) : courseTemplates.length === 0 ? (
          <EmptyState
            title="No questionnaires assigned"
            description="Create a form for this course, or edit an existing form to assign it here."
            action={
              <button
                type="button"
                onClick={() => onNavigate(instructorCourseFormPath(courseId))}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-sky-700 hover:bg-slate-50"
              >
                <MaterialIcon name="add" size={18} />
                Create form
              </button>
            }
          />
        ) : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {courseTemplates.map((template) => (
              <li key={template.id}>
                <button
                  type="button"
                  onClick={() => onNavigate(instructorCourseFormPath(courseId, template.id))}
                  className="interactive-card flex w-full flex-col gap-3 rounded-xl border border-slate-100 bg-white p-4 text-left shadow-sm"
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="font-semibold text-slate-900">{template.title}</span>
                    <Badge tone={template.isActive ? 'success' : 'neutral'}>
                      {template.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </span>
                  <span className="line-clamp-2 text-sm text-slate-600">
                    {template.description || 'No description'}
                  </span>
                  <span className="flex items-center justify-between gap-2 text-xs text-sky-700">
                    <span>
                      {template.questionCount} question{template.questionCount === 1 ? '' : 's'}
                      {' · '}
                      {template.courseCount === 1 ? 'This course' : `This course + ${template.courseCount - 1} more`}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 font-semibold">
                      Edit <MaterialIcon name="chevron_right" size={18} />
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard
        title="Daily check-in"
        icon="health_and_safety"
        description={
          dateKey
            ? `${calendarDayHeading(dateKey, timeZone)}${
                hasBudsForm && swimmers.length > 0 ? ` · ${submittedCount} of ${swimmers.length} submitted` : ''
              }`
            : undefined
        }
        action={
          <label className="flex flex-col gap-1">
            <span className="sr-only">Check-in date</span>
            <input
              type="date"
              value={dateKey ?? ''}
              onChange={(event) => {
                if (event.target.value) onDateChange(event.target.value)
              }}
              className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-sky-700"
            />
          </label>
        }
      >
        {budsLoading ? (
          <SkeletonRows label="Loading daily check-ins" />
        ) : budsError ? (
          <AlertMessage>{budsError}</AlertMessage>
        ) : !hasBudsForm ? (
          <div className="flex flex-col gap-3">
            {dailyError ? <AlertMessage>{dailyError}</AlertMessage> : null}
            <EmptyState
              title="No daily check-in"
              description="Add the standard daily health questions so families complete them on each Session day. You can edit the form afterwards."
              action={<Button type="button" disabled={addingDaily} onClick={() => void addDailyCheck()}>{addingDaily ? 'Adding…' : 'Add daily check'}</Button>}
            />
          </div>
        ) : swimmers.length === 0 ? (
          <EmptyState title="No check-ins yet" description="Check-ins appear here once students enroll." />
        ) : (
          <>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={submittedPercent}
              aria-label="Check-ins submitted"
              className="mb-4 h-2 overflow-hidden rounded bg-slate-100"
            >
              <div className="h-full bg-sky-700" style={{ width: `${submittedPercent}%` }} />
            </div>
            <ul className="divide-y divide-slate-100">
              {swimmers.map((swimmer) => (
                <BudsRow
                  key={`${swimmer.childId}-${dateKey ?? ''}`}
                  swimmer={swimmer}
                  entry={buds?.entriesByChild.get(swimmer.childId) ?? null}
                  timeZone={timeZone}
                  courseId={courseId}
                  dateKey={dateKey}
                  selfPath={selfPath}
                  onNavigate={onNavigate}
                />
              ))}
            </ul>
          </>
        )}
      </SectionCard>
    </div>
  )
}
