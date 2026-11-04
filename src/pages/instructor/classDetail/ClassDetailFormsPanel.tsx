import { useState } from 'react'
import type { SessionDeckSwimmer } from '../../../lib/api/sessionDeck'
import {
  AlertMessage,
  EmptyState,
  MaterialIcon,
  ProfileAvatar,
  SectionCard,
  StatusBadge,
} from '../../../components/ui'
import { INSTRUCTOR_FORMS_PATH, instructorSubmissionPath, instructorSwimmerPath } from '../../../lib/appNavigation'
import { cn } from '../../../lib/cn'
import { formatAnswer } from '../../../lib/formQuestions'
import { calendarDayHeading } from '../../../lib/timeZone/calendar'
import type { ChildBudsEntry, ClassBudsDay } from '../../../types/questionnaire'

function formatSignedTime(iso: string, timeZone: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, { timeZone, hour: 'numeric', minute: '2-digit' }).format(date)
}

function BudsRow({
  swimmer,
  entry,
  timeZone,
  classId,
  dateKey,
  selfPath,
  onNavigate,
}: {
  swimmer: SessionDeckSwimmer
  entry: ChildBudsEntry | null
  timeZone: string
  classId: string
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
            <span className="block truncate font-semibold text-slate-900 hover:text-cyan-800">{fullName}</span>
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
            className="-ml-2 inline-flex h-8 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-cyan-800 hover:bg-slate-100"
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
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-cyan-800">{group.label}</h4>
                    <dl className="mt-2 flex flex-col gap-2">
                      {group.answers.map((answer, index) => (
                        <div key={`${answer.question_text}-${index}`}>
                          <dt className="text-sm text-slate-600">{answer.question_text}</dt>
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
                      from: 'class',
                      classId,
                      date: dateKey ?? undefined,
                    }),
                  )
                }
                className="inline-flex h-9 items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-cyan-800 hover:bg-slate-50"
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

interface ClassDetailFormsPanelProps {
  classId: string
  swimmers: SessionDeckSwimmer[]
  timeZone: string
  dateKey: string | null
  buds: ClassBudsDay | null
  budsLoading: boolean
  budsError: string | null
  selfPath: string
  onNavigate: (path: string) => void
  onDateChange: (dateKey: string) => void
}

export function ClassDetailFormsPanel({
  classId,
  swimmers,
  timeZone,
  dateKey,
  buds,
  budsLoading,
  budsError,
  selfPath,
  onNavigate,
  onDateChange,
}: ClassDetailFormsPanelProps) {
  const hasBudsForm = Boolean(buds && buds.templateIds.length > 0)
  const submittedCount = buds ? swimmers.filter((swimmer) => buds.entriesByChild.has(swimmer.childId)).length : 0
  const submittedPercent = swimmers.length === 0 ? 0 : Math.round((submittedCount / swimmers.length) * 100)

  return (
    <SectionCard
      title="Daily BUDS"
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
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-cyan-700 focus:ring-2 focus:ring-cyan-700/20"
          />
        </label>
      }
    >
      {budsLoading ? (
        <p className="py-4 text-center text-sm text-slate-500">Loading check-ins…</p>
      ) : budsError ? (
        <AlertMessage>{budsError}</AlertMessage>
      ) : !hasBudsForm ? (
        <EmptyState
          title="No daily BUDS form"
          description="Add the ISR Daily BUDS questions to a questionnaire and assign it to this class."
          action={
            <button
              type="button"
              onClick={() => onNavigate(`${INSTRUCTOR_FORMS_PATH}?from=${encodeURIComponent(selfPath)}`)}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-cyan-800 hover:bg-slate-50"
            >
              <MaterialIcon name="assignment" size={18} />
              Open Forms
            </button>
          }
        />
      ) : swimmers.length === 0 ? (
        <EmptyState title="No check-ins yet" description="BUDS check-ins appear here once swimmers enroll." />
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
            <div
              className={cn('h-full', submittedPercent === 100 ? 'bg-cyan-700' : 'bg-cyan-700')}
              style={{ width: `${submittedPercent}%` }}
            />
          </div>
          <ul className="divide-y divide-slate-100">
            {swimmers.map((swimmer) => (
              <BudsRow
                key={`${swimmer.childId}-${dateKey ?? ''}`}
                swimmer={swimmer}
                entry={buds?.entriesByChild.get(swimmer.childId) ?? null}
                timeZone={timeZone}
                classId={classId}
                dateKey={dateKey}
                selfPath={selfPath}
                onNavigate={onNavigate}
              />
            ))}
          </ul>
        </>
      )}
    </SectionCard>
  )
}
