import { formatCalendarDateKey } from '../../lib/timeZone/calendar'
import { fetchParentCourseOutlook } from '../../lib/api/budsClearance'
import { questionnaireAnswerErrors } from '../../lib/questionnaireValidation'
import { sessionQuestionLabel } from '../../lib/sessionTerminology'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { RoleFlowLayout } from '../../components/layout/RoleFlowLayout'
import { BudsDailyCheckIn } from '../../components/forms/BudsDailyCheckIn'
import { SignatureCanvas } from '../../components/forms/SignatureCanvas'
import { AlertMessage, Button, Field, MaterialIcon } from '../../components/ui'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { controlClass } from '../../components/ui/styles'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import {
  fetchParentQuestionnaire,
  fetchPreviousDailyAnswers,
  SIGNATURE_AGREEMENT,
  submitFormSignature,
} from '../../lib/api/forms'
import { isLastMealQuestion, isSleepHoursQuestion } from '../../lib/budsFitness'
import type { AnswerSnapshot, ParentQuestionnaire } from '../../types/questionnaire'
import { fetchParentSwimmers } from '../../lib/api/swimmers'
import { parseParentQuestionnaireSearch } from '../../lib/appNavigation'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import { cn } from '../../lib/cn'

interface ParentQuestionnairePageProps {
  childId: string
  onBack: () => void
  onFinished: () => void
}

export function ParentQuestionnairePage({ childId, onBack, onFinished }: ParentQuestionnairePageProps) {
  const { pathname, search } = useAppPath()
  const fromSearch = parseParentQuestionnaireSearch(search)
  const pathTemplateId = pathname.match(/^\/swimmers\/[^/]+\/waiver\/([^/]+)\/?$/)?.[1] ?? null
  const courseId = fromSearch.courseId
  const templateId = fromSearch.templateId ?? pathTemplateId
  const { user } = useAuth()

  const submitLock = useRef(false)
  const [signatureKey, setSignatureKey] = useState(0)
  const [swimmerName, setSwimmerName] = useState<string | null>(null)
  const [courseName, setCourseName] = useState<string | null>(null)
  const [instructorName, setInstructorName] = useState<string | null>(null)
  const [acknowledged, setAcknowledged] = useState(false)
  const [acknowledgeError, setAcknowledgeError] = useState<string | null>(null)
  const [form, setForm] = useState<ParentQuestionnaire | null>(null)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [signature, setSignature] = useState<string | null>(null)
  const [signatureError, setSignatureError] = useState<string | null>(null)
  const [canCloneYesterday, setCanCloneYesterday] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      setError(null)
      setForm(null)
      setAnswers({})
      setSignature(null)
      setFieldErrors({})
      setSignatureError(null)
      setAcknowledged(false)
      setAcknowledgeError(null)
      setCanCloneYesterday(false)
      setCourseName(null)
      setInstructorName(null)
      if (!courseId || !templateId) {
        setLoading(false)
        return
      }
      try {
        const swimmers = user?.id ? await fetchParentSwimmers(user.id) : []
        const swimmer = swimmers.find((row) => row.id === childId)
        if (!swimmer) {
          if (!cancelled) setError('This student is not on your account.')
          return
        }
        const enrollment = swimmer.enrollments.find((row) => row.courseId === courseId && row.status !== 'inactive')
        if (!enrollment) {
          if (!cancelled) setError('This student is not enrolled in this course.')
          return
        }
        const questionnaire = await fetchParentQuestionnaire({ childId, courseId, templateId })
        if (cancelled) return
        if (!questionnaire) {
          setError('This form is not assigned to this course.')
          return
        }
        setSwimmerName(`${swimmer.firstName} ${swimmer.lastName}`)
        setCourseName(enrollment?.courseName ?? null)
        setInstructorName(enrollment?.instructorName ?? null)
        if (questionnaire.isDailyBuds) {
          const outlook = await fetchParentCourseOutlook([{ childId, courseId, swimmerName: `${swimmer.firstName} ${swimmer.lastName}` }])
          if (cancelled) return
          const session = outlook.find(row => row.childId === childId && row.courseId === courseId)
          if (!session?.meetsToday || !session.sessionStartsAt) {
            setError('There is no session scheduled for this student today. Return to Today to see the next session.')
            return
          }
          questionnaire.sessionStartsAt = session.sessionStartsAt
        }
        setForm(questionnaire)
        if (questionnaire.isDailyBuds && questionnaire.sessionDate && !questionnaire.alreadySigned) {
          const previous = await fetchPreviousDailyAnswers({
            childId,
            courseId,
            templateId,
            sessionDate: questionnaire.sessionDate,
          })
          if (!cancelled) setCanCloneYesterday(Boolean(previous?.length))
        } else if (!cancelled) {
          setCanCloneYesterday(false)
        }
      } catch (err) {
        if (!cancelled) setError(formatAppError(err))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [childId, courseId, templateId, user?.id, loadAttempt])

  async function updateToday() {
    if (!form?.sessionDate || !courseId || !templateId) return
    setError(null)
    try {
      const saved = await fetchPreviousDailyAnswers({ childId, courseId, templateId, sessionDate: form.sessionDate, current: true })
      const byText = new Map(saved?.map(row => [sessionQuestionLabel(row.question_text).trim().toLowerCase(), row.answer]))
      setAnswers(Object.fromEntries(form.questions.map(question =>
        [question.questionId, byText.get(sessionQuestionLabel(question.questionText).trim().toLowerCase()) ?? ''])))
      setForm({ ...form, alreadySigned: false })
    } catch (err) {
      setError(formatAppError(err))
    }
  }

  async function cloneYesterday() {
    if (!form?.sessionDate || !courseId || !templateId) return
    setError(null)
    try {
      const previous = await fetchPreviousDailyAnswers({
        childId,
        courseId,
        templateId,
        sessionDate: form.sessionDate,
      })
      if (!previous) {
        setCanCloneYesterday(false)
        return
      }
      const byText = new Map(previous.map((row) => [sessionQuestionLabel(row.question_text).trim().toLowerCase(), row.answer]))
      const next: Record<string, string> = {}
      let mealId: string | null = null
      for (const question of form.questions) {
        if (isLastMealQuestion(question.questionText)) {
          mealId = question.questionId
          next[question.questionId] = ''
          continue
        }
        next[question.questionId] = byText.get(sessionQuestionLabel(question.questionText).trim().toLowerCase()) ?? ''
      }
      setAnswers(next)
      setFieldErrors(mealId ? { [mealId]: 'Enter today’s meal time. Yesterday’s time is not reused.' } : {})
      if (mealId) {
        document.getElementById(`question-${mealId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    } catch (err) {
      setError(formatAppError(err))
    }
  }

  function setAnswer(questionId: string, value: string) {
    if (signature) {
      // The saved signature covered the earlier answers, so the box empties too.
      setSignature(null)
      setSignatureKey(key => key + 1)
      setSignatureError('Your answers changed. Please sign again.')
    }
    setAcknowledged(false)
    setAnswers((current) => ({ ...current, [questionId]: value }))
    setFieldErrors((current) => {
      if (!current[questionId]) return current
      const next = { ...current }
      delete next[questionId]
      return next
    })
  }

  function validateAnswers(questionnaire: ParentQuestionnaire) {
    const nextErrors = questionnaireAnswerErrors(questionnaire.questions, answers)
    setFieldErrors(nextErrors)
    const firstId = questionnaire.questions.find((question) => nextErrors[question.questionId])?.questionId
    if (firstId) {
      document.getElementById(`question-${firstId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
    return Object.keys(nextErrors).length === 0
  }

  function validate(questionnaire: ParentQuestionnaire) {
    const answersOk = validateAnswers(questionnaire)
    const needsAcknowledgement = questionnaire.isDailyBuds && !acknowledged
    setAcknowledgeError(needsAcknowledgement ? 'Confirm the location rule before sending.' : null)
    const missingSignature = !signature
    setSignatureError(missingSignature ? 'Sign in the box to agree.' : null)
    return answersOk && !missingSignature && !needsAcknowledgement
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (submitLock.current) return
    if (!form || !courseId || !templateId || !user?.id || form.alreadySigned) return
    setError(null)
    if (form.isDailyBuds && form.timeZone && form.sessionDate !== formatCalendarDateKey(new Date(), form.timeZone)) {
      setError('The session date has changed. Return to Today and open the current check-in before signing.')
      return
    }
    if (!validate(form)) return

    const snapshot: AnswerSnapshot[] = form.questions.map((question) => ({
      question_text: form.isDailyBuds ? question.questionText : question.displayLabel?.trim() || question.questionText,
      input_type: question.inputType,
      answer: (answers[question.questionId] ?? '').trim(),
    }))
    const legalText = [form.title, form.description, SIGNATURE_AGREEMENT].filter(Boolean).join('\n\n')

    submitLock.current = true
    setSubmitting(true)
    try {
      await submitFormSignature({
        childId,
        courseId,
        templateId,
        signedBy: user.id,
        answers: snapshot,
        legalTextSnapshot: legalText,
        signatureDataUrl: signature ?? '',
        sessionDate: form.sessionDate,
      })
      onFinished()
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      submitLock.current = false
      setSubmitting(false)
    }
  }

  const missingLink = !courseId || !templateId

  return (
    <RoleFlowLayout
      title={form?.isDailyBuds ? 'Daily check-in' : (form?.title ?? 'Form')}
      subtitle={
        form?.isDailyBuds
          ? 'Before today’s session'
          : swimmerName
            ? `For ${swimmerName}`
            : undefined
      }
      onBack={onBack}
      backLabel={form?.isDailyBuds ? 'Back to Today' : 'Back'}
    >
      {loading ? (
        <SkeletonRows label="Loading questionnaire" count={5} />
      ) : missingLink ? (
        <div className="grid justify-items-start gap-3 pb-8"><p className="text-body-md text-on-surface">This link doesn’t open a form. Open the form from Today or the student’s page.</p><Button type="button" onClick={onBack}>Go back</Button></div>
      ) : error && !form ? (
        <div className="flex flex-col items-start gap-3">
          <AlertMessage>{parentErrorMessage(error)}</AlertMessage>
          <Button type="button" variant="secondary" onClick={() => setLoadAttempt((value) => value + 1)}>Retry</Button>
        </div>
      ) : form?.alreadySigned ? (
        <div className="flex flex-col items-start gap-3 pb-8">
          <p className="text-body-md text-on-surface">{form.isDailyBuds ? 'Today’s check-in is saved.' : 'This form is already signed.'}</p>
          {error ? <AlertMessage>{parentErrorMessage(error)}</AlertMessage> : null}
          {form.isDailyBuds ? <Button type="button" onClick={() => void updateToday()}>Update today’s check-in</Button> : null}
          <Button type="button" variant="secondary" onClick={onBack}>Back</Button>
        </div>
      ) : form?.isDailyBuds && swimmerName ? (
        <BudsDailyCheckIn
          form={form}
          swimmerName={swimmerName}
          courseName={courseName}
          instructorName={instructorName}
          answers={answers}
          fieldErrors={fieldErrors}
          signatureError={signatureError ?? undefined}
          acknowledged={acknowledged}
          acknowledgeError={acknowledgeError ? parentErrorMessage(acknowledgeError) : acknowledgeError}
          submitting={submitting}
          error={error ? parentErrorMessage(error) : error}
          signerName={user?.fullName}
          onAnswer={setAnswer}
          onAcknowledge={(value) => {
            setAcknowledged(value)
            if (value) setAcknowledgeError(null)
          }}
          onSignature={(dataUrl) => {
            setSignature(dataUrl)
            if (dataUrl) setSignatureError(null)
          }}
          onReview={() => (form ? validateAnswers(form) : false)}
          onSubmit={(event) => void handleSubmit(event)}
          canCloneYesterday={canCloneYesterday}
          onCloneYesterday={() => void cloneYesterday()}
        />
      ) : form ? (
        <form className="flex flex-col gap-4 pb-10 pt-4" onSubmit={(event) => void handleSubmit(event)}>
          {form.logoUrl ? <div className="rounded-2xl border border-slate-100 bg-white p-4"><img src={form.logoUrl} alt={`${form.title} logo`} className="max-h-24 max-w-56 object-contain object-left" /></div> : null}
          {form.description ? (
            <p className="text-body-md text-on-surface-variant">{form.description}</p>
          ) : null}

          {form.questions.map((question) => (
            <div key={question.questionId} id={`question-${question.questionId}`} className="flex flex-col gap-2">
              {question.inputType === 'textarea' ? (
                <Field
                  id={`answer-${question.questionId}`}
                  label={sessionQuestionLabel(question.displayLabel ?? question.questionText)}
                  hint={question.isRequired ? 'Required' : undefined}
                  error={fieldErrors[question.questionId]}
                >
                  <textarea
                    id={`answer-${question.questionId}`}
                    value={answers[question.questionId] ?? ''}
                    rows={question.textareaRows ?? 4}
                    placeholder={question.placeholder ?? undefined}
                    aria-invalid={Boolean(fieldErrors[question.questionId])}
                    onChange={(event) => setAnswer(question.questionId, event.target.value)}
                    className={cn(controlClass, 'h-auto min-h-28 py-3')}
                  />
                </Field>
              ) : null}

              {question.inputType === 'text' ? (
                <Field
                  id={`answer-${question.questionId}`}
                  label={sessionQuestionLabel(question.displayLabel ?? question.questionText)}
                  hint={question.isRequired ? 'Required' : undefined}
                  error={fieldErrors[question.questionId]}
                >
                  <input
                    id={`answer-${question.questionId}`}
                    type={
                      isLastMealQuestion(question.questionText)
                        ? 'time'
                        : isSleepHoursQuestion(question.questionText)
                          ? 'number'
                          : 'text'
                    }
                    min={isSleepHoursQuestion(question.questionText) ? 0 : undefined}
                    max={isSleepHoursQuestion(question.questionText) ? 24 : undefined}
                    step={isSleepHoursQuestion(question.questionText) ? 0.5 : undefined}
                    value={answers[question.questionId] ?? ''}
                    placeholder={question.placeholder ?? undefined}
                    aria-invalid={Boolean(fieldErrors[question.questionId])}
                    onChange={(event) => setAnswer(question.questionId, event.target.value)}
                    className={controlClass}
                  />
                </Field>
              ) : null}

              {question.inputType === 'yes_no' ? (
                <div
                  role="group"
                  aria-labelledby={`question-label-${question.questionId}`}
                  className="flex flex-col gap-3 rounded-2xl bg-surface-container-lowest p-card-padding shadow-[0_4px_16px_-2px_rgba(11,37,69,0.06)]"
                >
                  <p id={`question-label-${question.questionId}`} className="text-headline-sm text-on-surface">
                    {sessionQuestionLabel(question.displayLabel ?? question.questionText)}
                    {question.isRequired ? (
                      <span className="ml-2 text-label-sm text-primary">Required</span>
                    ) : null}
                  </p>
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    {(['yes', 'no'] as const).map((choice) => {
                      const selected = answers[question.questionId] === choice
                      return (
                        <button
                          key={choice}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setAnswer(question.questionId, choice)}
                          className={cn(
                            'flex h-14 items-center justify-center gap-2 rounded-lg border border-slate-300 text-label-lg active:scale-95',
                            selected
                              ? 'bg-secondary-container text-on-secondary-container shadow-[0_4px_12px_rgba(0,108,73,0.18)]'
                              : 'bg-surface-container-low text-on-surface-variant',
                          )}
                        >
                          <MaterialIcon
                            name={choice === 'yes' ? 'check_circle' : 'cancel'}
                            size={22}
                            filled={selected}
                          />
                          {choice === 'yes' ? 'Yes' : 'No'}
                        </button>
                      )
                    })}
                  </div>
                  {fieldErrors[question.questionId] ? (
                    <p role="alert" className="text-body-sm text-error">
                      {fieldErrors[question.questionId]}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {question.inputType === 'select' ? (
                <Field
                  id={`answer-${question.questionId}`}
                  label={sessionQuestionLabel(question.displayLabel ?? question.questionText)}
                  hint={question.isRequired ? 'Required' : undefined}
                  error={fieldErrors[question.questionId]}
                >
                  <select
                    id={`answer-${question.questionId}`}
                    value={answers[question.questionId] ?? ''}
                    aria-invalid={Boolean(fieldErrors[question.questionId])}
                    onChange={(event) => setAnswer(question.questionId, event.target.value)}
                    className={controlClass}
                  >
                    <option value="">{question.placeholder || 'Choose one'}</option>
                    {question.options.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </Field>
              ) : null}
            </div>
          ))}

          <SignatureCanvas
            key={signatureKey}
            signerName={user?.fullName}
            error={signatureError ?? undefined}
            onChange={(dataUrl) => {
              setSignature(dataUrl)
              if (dataUrl) setSignatureError(null)
            }}
          />

          {error ? <p className="text-body-sm text-error">{parentErrorMessage(error)}</p> : null}

          <Button type="submit" fullWidth className="h-14 rounded-lg text-headline-sm shadow-[0_8px_20px_-4px_rgba(11,37,69,0.35)]" disabled={submitting}>
            {submitting ? 'Saving…' : 'I agree & sign'}
            <MaterialIcon name="arrow_forward" size={22} />
          </Button>
        </form>
      ) : null}
    </RoleFlowLayout>
  )
}
