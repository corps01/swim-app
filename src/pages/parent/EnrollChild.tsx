import { SessionCapacityPreview } from '../../components/enrollment/SessionCapacityPreview'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { RoleFlowLayout } from '../../components/layout/RoleFlowLayout'
import { CourseContextBanner, CourseDetailRows } from '../../components/home/CourseContextBanner'
import { ChildDetailsStep } from '../../components/enrollment/ChildDetailsStep'
import { CourseCodeInput, type CourseCodeInputHandle } from '../../components/enrollment/CourseCodeInput'
import { useAppPath } from '../../hooks/useAppPath'
import { parentSwimmerPath } from '../../lib/appNavigation'
import { useAuth } from '../../hooks/useAuth'
import { useEnrollment } from '../../hooks/useEnrollment'
import { useParentSwimmers } from '../../hooks/useParentSwimmers'
import { fetchParentCourseInviteCode } from '../../lib/api/forms'
import type { SwimmerCourseEnrollment } from '../../lib/swimmers'
import { resolveCourseByCode } from '../../lib/api/courses'
import { accentForCourse } from '../../lib/courseAccent'
import {
  COURSE_CODE_LENGTH,
  COURSE_CODE_NOT_FOUND_MESSAGE,
  clearInviteQueryParam,
  DUPLICATE_COURSE_ENROLLMENT_MESSAGE,
  normalizeCourseCodeInput,
  readInviteCodeFromLocation,
} from '../../lib/courseCode'
import {
  clearPendingInviteIfMatches,
  clearStoredPendingInviteCode,
  getStoredPendingSlot,
  setStoredPendingInviteCode,
  setStoredPendingSlot,
} from '../../lib/pendingInvite'
import { fetchSlotOpenDays } from '../../lib/api/courseSlots'
import { clockFromSlotParam, formatTime12h, weekdayListLabel } from '../../lib/courseSchedule'
import type { ChildEnrollmentDraft, EnrollChildResult } from '../../types/enrollment'
import type { ResolvedCourseInvite } from '../../types/course'
import { Button, Card, MaterialIcon, MoreActions, ProfileAvatar } from '../../components/ui'
import { formatAppError } from '../../lib/errors'
import { cn } from '../../lib/cn'
import { joinCourseWaitlist } from '../../lib/api/courseWaitlist'
import { PARENT_WAITLIST_PATH } from '../../lib/appNavigation'

const emptyChild: ChildEnrollmentDraft = {
  firstName: '',
  lastName: '',
  dateOfBirth: '',
  notes: '',
}

function enrollmentRequestKey(parentId: string, courseCode: string): string {
  return `splashpass:enrollment-request:${parentId}:${courseCode}`
}

interface EnrollChildProps {
  onSignOut: () => void
  onBack: () => void
  onFinished: () => void
}

export function EnrollChild({ onSignOut, onBack, onFinished }: EnrollChildProps) {
  const { user } = useAuth()
  const { navigate } = useAppPath()
  const { swimmers, loading: swimmersLoading, error: swimmersError, refresh: refreshSwimmers } = useParentSwimmers(user?.id)
  const { submitEnrollment, submitting, error, clearError } = useEnrollment()

  const initialCode = useMemo(() => readInviteCodeFromLocation(), [])
  const deepLinkInviteRef = useRef(initialCode)
  const [step, setStep] = useState<'form' | 'success'>('form')
  const [modeOverride, setModeOverride] = useState<'existing' | 'new' | null>(null)
  const [choosingSwimmer, setChoosingSwimmer] = useState(() => !new URLSearchParams(window.location.search).get('childId'))
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null)
  const [newChild, setNewChild] = useState<ChildEnrollmentDraft>(emptyChild)
  const [courseCode, setCourseCode] = useState(initialCode)
  const [suggestionLoading, setSuggestionLoading] = useState<string | null>(null)
  const [suggestionError, setSuggestionError] = useState<string | null>(null)
  const [codeError, setCodeError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [successResult, setSuccessResult] = useState<EnrollChildResult | null>(null)
  const [resolvedCourse, setResolvedCourse] = useState<ResolvedCourseInvite | null>(null)
  const [codeRetry, setCodeRetry] = useState(0)
  const [resolvingCourse, setResolvingCourse] = useState(false)
  const [showCodeEntry, setShowCodeEntry] = useState(() => initialCode.length !== COURSE_CODE_LENGTH)
  const [inviteLinkHint, setInviteLinkHint] = useState<string | null>(null)
  /** Session time from a session time invite link (`&slot=HHMM`), kept through sign-in. */
  const [slotStart, setSlotStart] = useState<string | null>(() =>
    initialCode ? clockFromSlotParam(new URLSearchParams(window.location.search).get('slot') ?? getStoredPendingSlot()) : null,
  )
  const [slotOpenDays, setSlotOpenDays] = useState<number[] | null>(null)
  const [slotError, setSlotError] = useState<string | null>(null)
  const [slotRetry, setSlotRetry] = useState(0)
  const enrollmentRequest = useRef<{ payload: string; id: string } | null>(null)
  const [slotChecking, setSlotChecking] = useState(false)
  const [waitlistBusy,setWaitlistBusy] = useState(false)
  const [waitlistMessage,setWaitlistMessage] = useState('')
  const [waitlistError,setWaitlistError] = useState('')
  const [claimedDays, setClaimedDays] = useState<number[] | null>(null)
  const courseCodeInputRef = useRef<CourseCodeInputHandle>(null)
  const submitLockRef = useRef(false)
  const waitlistRequestRef = useRef<string|null>(null)

  useEffect(() => {
    const rawInvite = new URLSearchParams(window.location.search).get('invite')
    if (!rawInvite) return

    const normalized = normalizeCourseCodeInput(rawInvite)
    if (normalized.length !== COURSE_CODE_LENGTH) {
      clearInviteQueryParam()
      clearStoredPendingInviteCode()
      deepLinkInviteRef.current = ''
      setCourseCode('')
      setSlotStart(null)
      setShowCodeEntry(true)
      setInviteLinkHint('That invite link was not valid. Enter the course code from your instructor.')
      return
    }

    deepLinkInviteRef.current = normalized
    setCourseCode(normalized)
    setStoredPendingInviteCode(normalized)
    setStoredPendingSlot(new URLSearchParams(window.location.search).get('slot'))
    setShowCodeEntry(false)
    setInviteLinkHint(null)
  }, [])

  const hasSwimmers = swimmers.length > 0
  const mode: 'existing' | 'new' = hasSwimmers ? (modeOverride ?? 'existing') : 'new'

  useEffect(() => {
    if (swimmersLoading) return
    if (!hasSwimmers) {
      setSelectedChildId(null)
      return
    }
    const childIdFromUrl = new URLSearchParams(window.location.search).get('childId')?.trim()
    const urlMatch =
      childIdFromUrl && swimmers.some((row) => row.id === childIdFromUrl) ? childIdFromUrl : null
    setSelectedChildId((current) => {
      if (current && swimmers.some((row) => row.id === current)) return current
      return urlMatch ?? swimmers[0]?.id ?? null
    })
  }, [swimmers, swimmersLoading, hasSwimmers])
  const isFirstChildFlow = !swimmersLoading && !swimmersError && !hasSwimmers
  const normalizedCourseCode = normalizeCourseCodeInput(courseCode)
  const courseReady = normalizedCourseCode.length === COURSE_CODE_LENGTH && Boolean(resolvedCourse)
  const showStudentSection = !swimmersLoading && !swimmersError && (courseReady || hasSwimmers)

  useEffect(() => {
    if (normalizedCourseCode.length !== COURSE_CODE_LENGTH) {
      setResolvedCourse(null)
      setResolvingCourse(false)
      return
    }

    let cancelled = false
    setResolvingCourse(true)
    setResolvedCourse(null)
    void (async () => {
      try {
        const result = await resolveCourseByCode(normalizedCourseCode)
        if (cancelled) return
        setResolvedCourse(result)
        if (result) {
          setCodeError(null)
          setInviteLinkHint(null)
          setShowCodeEntry(false)
        } else if (
          deepLinkInviteRef.current &&
          normalizedCourseCode === deepLinkInviteRef.current
        ) {
          clearInviteQueryParam()
          clearPendingInviteIfMatches(normalizedCourseCode)
          deepLinkInviteRef.current = ''
          setCourseCode('')
          setResolvedCourse(null)
          setShowCodeEntry(true)
          setCodeError(null)
          setInviteLinkHint(
            'That invite link is no longer valid. Enter the course code from your instructor.',
          )
        } else {
          clearPendingInviteIfMatches(normalizedCourseCode)
          setCodeError(COURSE_CODE_NOT_FOUND_MESSAGE)
        }
      } catch (err) {
        if (cancelled) return
        setResolvedCourse(null)
        setShowCodeEntry(true)
        setCodeError(formatAppError(err))
      } finally {
        if (!cancelled) setResolvingCourse(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [normalizedCourseCode, codeRetry])

  useEffect(() => {
    if (!resolvedCourse || !slotStart) {
      setSlotOpenDays(null)
      return
    }
    let cancelled = false
    setSlotChecking(true)
    setSlotError(null)
    void fetchSlotOpenDays(resolvedCourse.courseCode, slotStart)
      .then((days) => {
        if (!cancelled) setSlotOpenDays(days ?? [])
      })
      .catch((error) => {
        if (!cancelled) {
          setSlotOpenDays(null)
          setSlotError(formatAppError(error))
        }
      })
      .finally(() => {
        if (!cancelled) setSlotChecking(false)
      })
    return () => {
      cancelled = true
    }
  }, [resolvedCourse, slotStart, slotRetry])

  function joinWithoutSlot() {
    setSlotStart(null)
    setSlotOpenDays(null)
    setStoredPendingSlot(null)
    const url = new URL(window.location.href)
    url.searchParams.delete('slot')
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
  }

  function resetFlow() {
    setModeOverride(hasSwimmers ? 'existing' : 'new')
    setSelectedChildId(hasSwimmers ? (swimmers[0]?.id ?? null) : null)
    setChoosingSwimmer(true)
    setNewChild(emptyChild)
    const invite = readInviteCodeFromLocation()
    deepLinkInviteRef.current = invite
    setCourseCode(invite)
    setResolvedCourse(null)
    setShowCodeEntry(invite.length !== COURSE_CODE_LENGTH)
    setInviteLinkHint(null)
    setCodeError(null)
    setFormError(null)
    setSuccessResult(null)
    setClaimedDays(null)
    clearError()
    setStep('form')
  }

  function handleExit() {
    clearStoredPendingInviteCode()
    clearInviteQueryParam()
    onBack()
  }

  function handleChangeCourse() {
    clearInviteQueryParam()
    clearStoredPendingInviteCode()
    setSlotStart(null)
    deepLinkInviteRef.current = ''
    setShowCodeEntry(true)
    setResolvedCourse(null)
    setCourseCode('')
    setInviteLinkHint(null)
    setCodeError(null)
    setFormError(null)
    clearError()
  }

  function childIsValid(): boolean {
    if (mode === 'existing') return Boolean(selectedChildId)
    return (
      newChild.firstName.trim() !== '' &&
      newChild.lastName.trim() !== '' &&
      newChild.dateOfBirth !== ''
    )
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (submitLockRef.current || swimmersLoading || swimmersError || resolvingCourse || !courseReady || slotBlocked) return
    submitLockRef.current = true
    setCodeError(null)
    setFormError(null)
    clearError()

    if (!user) {
      submitLockRef.current = false
      return
    }

    if (!childIsValid()) {
      submitLockRef.current = false
      return
    }

    const normalizedCode = courseCodeInputRef.current?.flushNormalization() ?? normalizeCourseCodeInput(courseCode)
    setCourseCode(normalizedCode)
    if (normalizedCode.length !== COURSE_CODE_LENGTH) {
      setCodeError(COURSE_CODE_NOT_FOUND_MESSAGE)
      submitLockRef.current = false
      return
    }

    const input =
      mode === 'existing' && selectedChildId
        ? {
            parentUserId: user.id,
            courseCode: normalizedCode,
            childId: selectedChildId,
          }
        : {
            parentUserId: user.id,
            courseCode: normalizedCode,
            child: newChild,
          }

    try {
      const payload = JSON.stringify({ ...input, slotStart, slotDays: slotOpenDays })
      const requestKey = enrollmentRequestKey(user.id, normalizedCode)
      if (enrollmentRequest.current?.payload !== payload) {
        let storedId: string | null = null
        if (!enrollmentRequest.current) {
          try {
            storedId = sessionStorage.getItem(requestKey)
          } catch {
            // Keep same-page retries safe when storage is unavailable.
          }
        }
        enrollmentRequest.current = { payload, id: storedId ?? crypto.randomUUID() }
        try {
          sessionStorage.setItem(requestKey, enrollmentRequest.current.id)
        } catch {
          // The in-memory request id still covers retries in this screen.
        }
      }
      const submitWithRequestId = (requestId: string) => submitEnrollment({
        ...input,
        requestId,
        slotStart,
        slotDays: slotStart ? slotOpenDays : null,
      })
      let outcome = await submitWithRequestId(enrollmentRequest.current.id)
      if ('error' in outcome && outcome.error.toLowerCase().includes('enrollment request changed')) {
        const requestId = crypto.randomUUID()
        enrollmentRequest.current = { payload, id: requestId }
        try {
          sessionStorage.setItem(requestKey, requestId)
        } catch {
          // The request can still complete without persistence across refreshes.
        }
        outcome = await submitWithRequestId(requestId)
      }
      if ('result' in outcome) {
        try {
          sessionStorage.removeItem(requestKey)
        } catch {
          // A stale id will be rejected by the payload check and then rotated.
        }
        enrollmentRequest.current = null
        setClaimedDays(outcome.result.claimedDays ?? null)
        setSuccessResult(outcome.result)
        clearStoredPendingInviteCode()
        clearInviteQueryParam()
        void refreshSwimmers()
        setStep('success')
        return
      }

      const message = outcome.error
      if (message === DUPLICATE_COURSE_ENROLLMENT_MESSAGE) {
        setFormError(message)
        return
      }
      if (
        message === COURSE_CODE_NOT_FOUND_MESSAGE ||
        message.toLowerCase().includes('course code') ||
        message.toLowerCase().includes('not found')
      ) {
        setCodeError(COURSE_CODE_NOT_FOUND_MESSAGE)
      }
    } finally {
      submitLockRef.current = false
    }
  }

  const displayError = codeError
  const slotBlocked = Boolean(slotStart) && (slotChecking || slotOpenDays === null || slotOpenDays.length === 0)
  const courseFull = resolvedCourse?.status==='full' || resolvedCourse?.spotsLeft===0

  const selectedSwimmer = swimmers.find((swimmer) => swimmer.id === selectedChildId)

  const suggestedCourses = useMemo(() => {
    const enrolledIds = new Set(
      mode === 'existing'
        ? selectedSwimmer?.enrollments.filter((entry) => entry.status !== 'inactive').map((entry) => entry.courseId)
        : [],
    )
    const suggestions = new Map<string, { course: SwimmerCourseEnrollment; swimmers: string[] }>()
    for (const swimmer of swimmers) {
      if (mode === 'existing' && swimmer.id === selectedChildId) continue
      for (const course of swimmer.enrollments) {
        if (!course.courseId || course.status !== 'active' || enrolledIds.has(course.courseId)) continue
        const existing = suggestions.get(course.courseId)
        const name = `${swimmer.firstName} ${swimmer.lastName}`.trim()
        if (existing) {
          if (!existing.swimmers.includes(name)) existing.swimmers.push(name)
        } else {
          suggestions.set(course.courseId, { course, swimmers: [name] })
        }
      }
    }
    return [...suggestions.values()]
  }, [swimmers, selectedSwimmer, selectedChildId, mode])

  async function chooseSuggestedCourse(courseId: string) {
    setSuggestionLoading(courseId)
    setSuggestionError(null)
    try {
      const code = await fetchParentCourseInviteCode(courseId)
      if (!code) throw new Error('This course is no longer available. Ask your instructor for a current code.')
      handleChangeCourse()
      setCourseCode(normalizeCourseCodeInput(code))
    } catch (error) {
      setSuggestionError(formatAppError(error))
    } finally {
      setSuggestionLoading(null)
    }
  }

  const childDisplayName = useMemo(() => {
    if (mode === 'existing' && selectedSwimmer) {
      return `${selectedSwimmer.firstName} ${selectedSwimmer.lastName}`.trim()
    }
    const first = newChild.firstName.trim()
    const last = newChild.lastName.trim()
    if (!first) return null
    return last ? `${first} ${last}` : first
  }, [mode, selectedSwimmer, newChild.firstName, newChild.lastName])

  const submitButtonLabel = useMemo(() => {
    if (submitting) {
      return isFirstChildFlow ? 'Adding & joining…' : 'Enrolling…'
    }
    if (isFirstChildFlow && courseReady) {
    return 'Add student and join course'
    }
    const courseName = resolvedCourse?.courseName
    if (childDisplayName && courseName) {
      return `Enroll ${childDisplayName} in ${courseName}`
    }
    if (courseName) return `Enroll in ${courseName}`
    return 'Confirm enrollment'
  }, [submitting, isFirstChildFlow, courseReady, childDisplayName, resolvedCourse?.courseName])

  const formTitle =
    step === 'success'
      ? 'Joined course'
      : isFirstChildFlow && !courseReady
        ? 'Enter course code'
        : isFirstChildFlow && courseReady
          ? 'Add your student'
          : 'Add a course'

  const formSubtitle =
    step === 'success'
      ? undefined
      : isFirstChildFlow && !courseReady
        ? 'Start with the code or link your instructor shared.'
        : isFirstChildFlow && courseReady
          ? 'Confirm your child’s details to finish enrolling.'
          : resolvedCourse
            ? 'Review the course details, then confirm enrollment.'
            : 'Enter the code your instructor shared to enroll your student.'

  return (
    <RoleFlowLayout
      title={formTitle}
      subtitle={formSubtitle}
      onBack={step === 'success' ? undefined : handleExit}
      onSignOut={step === 'success' ? undefined : onSignOut}
      variant="flow"
    >
      {step === 'form' ? (
        <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4">
          {showStudentSection && !swimmersLoading ? (
            <section aria-label="Student" className="flex flex-col gap-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {mode === 'existing' && selectedSwimmer && !choosingSwimmer ? 'Enrolling student' : mode === 'new' ? 'Add a student' : 'Choose a student'}
              </h2>
              {mode === 'existing' && selectedSwimmer && !choosingSwimmer ? (
                <div className="flex items-center gap-3">
                  <ProfileAvatar firstName={selectedSwimmer.firstName} lastName={selectedSwimmer.lastName} size="md" />
                  <p className="min-w-0 flex-1 break-words text-lg font-bold text-slate-900">{childDisplayName}</p>
                  <button type="button" disabled={submitting} onClick={() => setChoosingSwimmer(true)} className="min-h-11 rounded-lg px-2 text-sm font-semibold text-sky-800 hover:bg-sky-50">Change</button>
                </div>
              ) : null}
              {showStudentSection && hasSwimmers && (choosingSwimmer || mode === 'new' || !selectedSwimmer) ? (
                <div role="group" aria-label="Student type" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                  <Button
                    type="button"
                    variant="secondary"
                    aria-pressed={mode === 'existing'}
                    className={cn('h-10 rounded-lg text-sm shadow-none', mode === 'existing' ? 'bg-white text-sky-800 shadow-sm' : 'bg-transparent text-slate-600')}
                    onClick={() => setModeOverride('existing')}
                  >
                    Existing student
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    aria-pressed={mode === 'new'}
                    className={cn('h-10 rounded-lg text-sm shadow-none', mode === 'new' ? 'bg-white text-sky-800 shadow-sm' : 'bg-transparent text-slate-600')}
                    onClick={() => setModeOverride('new')}
                  >
                    New student
                  </Button>
                </div>
              ) : null}

              {showStudentSection && hasSwimmers && mode === 'existing' && (choosingSwimmer || !selectedSwimmer) ? (
                <div>
                  <ul className="flex flex-col gap-2">
                    {swimmers.map((swimmer) => {
                      const selected = selectedChildId === swimmer.id
                      return (
                        <li key={swimmer.id}>
                          <button
                            type="button"
                            onClick={() => { setSelectedChildId(swimmer.id); setChoosingSwimmer(false) }}
                            aria-pressed={selected}
                            className={cn(
                              'flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left transition-colors',
                              selected
                                ? 'border-sky-600 bg-sky-50'
                                : 'border-slate-200 bg-white hover:bg-slate-50',
                            )}
                          >
                            <ProfileAvatar firstName={swimmer.firstName} lastName={swimmer.lastName} size="md" />
                            <span>
                              <span className="block text-sm font-semibold text-slate-900">
                                {swimmer.firstName} {swimmer.lastName}
                              </span>
                              <span className="text-xs text-slate-500">
                                DOB {swimmer.dateOfBirth}
                              </span>
                            </span>
                            {selected ? <MaterialIcon name="check_circle" size={20} className="ml-auto text-sky-800" /> : null}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ) : showStudentSection && !swimmersLoading && mode === 'new' && (courseReady || !isFirstChildFlow) ? (
                <ChildDetailsStep
                  value={newChild}
                  onChange={(patch) => setNewChild((current) => ({ ...current, ...patch }))}
                  onContinue={() => undefined}
                  hideActions
                  showStepHeader={false}
                />
              ) : null}

            </section>
          ) : null}

          {resolvedCourse && !showCodeEntry && !resolvingCourse ? (
            <button
              type="button"
              className="-mb-1 flex items-center gap-1 self-start text-body-sm font-semibold text-primary"
              onClick={handleChangeCourse}
            >
              <MaterialIcon name="arrow_back" size={18} />
              Enter a different code
            </button>
          ) : null}

          {resolvingCourse ? (
            <p className="text-body-md text-on-surface-variant">Looking up course…</p>
          ) : resolvedCourse && !showCodeEntry ? (
            <CourseContextBanner
              accent={accentForCourse(resolvedCourse.courseId)}
              title={resolvedCourse.courseName}
              pill="Course confirmed"
            >
              <CourseDetailRows
                accent={accentForCourse(resolvedCourse.courseId)}
                schedule={
                  resolvedCourse.scheduleDetails || 'Ask your instructor for session times'
                }
                location={resolvedCourse.location || 'Ask your instructor for the location'}
                courseTypeName={resolvedCourse.courseTypeName}
                instructor={resolvedCourse.instructorName}
                price={resolvedCourse.price}
                currency={resolvedCourse.currency}
                paymentTermsNotes={resolvedCourse.paymentTermsNotes}
                paymentSchedule={resolvedCourse.paymentSchedule}
              />
              {resolvedCourse.spotsLeft !== null && <p role="status" className="mt-3 text-sm font-semibold text-slate-700">{resolvedCourse.spotsLeft===0?'Course is full':`${resolvedCourse.spotsLeft} Course places available`}</p>}
            </CourseContextBanner>
          ) : (
            <div className="flex flex-col gap-2">
              {inviteLinkHint ? (
                <p className="text-body-sm text-on-surface-variant" role="status">
                  {inviteLinkHint}
                </p>
              ) : null}
              <section aria-label="Course" className="rounded-xl border border-slate-100 bg-white p-5 shadow-sm">
                <h2 className="mb-1 text-lg font-bold text-slate-900">Find the course</h2>
                <p className="mb-4 text-sm text-slate-600">
                  {suggestedCourses.length > 0
                    ? 'Choose a course your family already attends, or enter a code for a different course.'
                    : 'Enter the 6-character code from your instructor. Course details will appear before you enroll.'}
                </p>
                {suggestedCourses.length > 0 ? (
                  <div className="mb-5">
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Courses your family attends</h3>
                    <div className="flex flex-col gap-2">
                      {suggestedCourses.map(({ course, swimmers: enrolledNames }) => (
                        <button
                          key={course.courseId}
                          type="button"
                          disabled={submitting || Boolean(suggestionLoading)}
                          onClick={() => void chooseSuggestedCourse(course.courseId!)}
                          className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left hover:bg-slate-100 focus-visible:outline-sky-800 disabled:opacity-50"
                        >
                          <span className="min-w-0">
                            <span className="block break-words text-sm font-semibold text-sky-800">{course.courseName || 'Course'}</span>
                            <span className="mt-1 block text-sm text-slate-600">{enrolledNames.join(', ')} already enrolled</span>
                            {course.instructorName || course.scheduleDetails ? (
                              <span className="mt-1 block text-xs text-slate-500">{[course.instructorName ? `Instructor ${course.instructorName}` : null, course.scheduleDetails].filter(Boolean).join(' · ')}</span>
                            ) : null}
                          </span>
                          <MaterialIcon name="chevron_right" size={20} className="text-slate-400" />
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
                {suggestionLoading ? <p role="status" className="mb-3 text-sm text-slate-500">Looking up course…</p> : null}
                {suggestionError ? <p role="alert" className="mb-3 text-sm text-red-800">{suggestionError}</p> : null}
                {suggestedCourses.length > 0 ? <p className="mb-3 border-t border-slate-100 pt-4 text-sm font-semibold text-slate-700">Or use a course code</p> : null}
                <CourseCodeInput
                  ref={courseCodeInputRef}
                  value={courseCode}
                  onChange={(next) => {
                    setCodeError(null)
                    setInviteLinkHint(null)
                    setFormError(null)
                    clearError()
                    setCourseCode(next)
                    setShowCodeEntry(true)
                    if (normalizeCourseCodeInput(next) !== deepLinkInviteRef.current) {
                      deepLinkInviteRef.current = ''
                    }
                  }}
                  error={displayError ?? undefined}
                  disabled={submitting || Boolean(suggestionLoading)}
                />
              </section>
            </div>
          )}

          {resolvedCourse && !showCodeEntry && !resolvingCourse ? <SessionCapacityPreview code={resolvedCourse.courseCode} refreshKey={slotRetry} onRefresh={() => setSlotRetry(n => n + 1)} selected={slotStart} onSelect={setSlotStart} /> : null}
          {resolvedCourse && !showCodeEntry && !resolvingCourse && slotStart ? (
            slotError ? (
              <div role="alert"><p>{slotError}</p><Button type="button" onClick={() => setSlotRetry(n => n + 1)}>Retry session time</Button></div>
            ) : slotChecking ? (
              <p className="text-sm text-slate-500">Checking your session time…</p>
            ) : slotOpenDays && slotOpenDays.length > 0 ? (
              <div className="flex items-start gap-3 rounded-xl border border-emerald-400 bg-emerald-50 px-4 py-3">
                <MaterialIcon name="schedule" size={20} className="mt-0.5 shrink-0 text-emerald-700" />
                <div>
                  <p className="font-semibold text-emerald-800">
                    Session time: {formatTime12h(slotStart)} on {weekdayListLabel(slotOpenDays)}
                  </p>
                  <p className="text-sm text-emerald-800">Your student takes this time when you finish enrolling.</p>
                </div>
              </div>
            ) : slotOpenDays ? (
              <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
                <p className="text-sm text-amber-900">
                  The {formatTime12h(slotStart)} session time is already taken. Ask your instructor for a new link, or join
                  the course without a session time and your instructor will choose one.
                </p>
                <button
                  type="button"
                  onClick={joinWithoutSlot}
                  className="inline-flex h-9 items-center self-start rounded-lg border border-amber-300 bg-white px-3 text-sm font-semibold text-amber-900 hover:bg-amber-100"
                >
                  Join without a session time
                </button>
              </div>
            ) : null
          ) : null}

          {codeError && normalizedCourseCode.length === COURSE_CODE_LENGTH ? (
            <Button type="button" variant="secondary" disabled={resolvingCourse} onClick={() => setCodeRetry(value => value + 1)}>Retry course lookup</Button>
          ) : null}
          {swimmersError ? (
            <div role="alert" className="flex flex-col gap-2 text-red-800">
              <p>{swimmersError}</p>
              <Button type="button" variant="secondary" onClick={() => void refreshSwimmers()}>Retry students</Button>
            </div>
          ) : null}
          {swimmersLoading ? (
              <p className="text-body-md text-on-surface-variant">Loading students…</p>
          ) : null}

          {formError ? (
            <p className="text-body-sm text-error" role="alert">{formError}</p>
          ) : null}
          {error && !codeError && !formError ? (
            <p className="text-body-sm text-error" role="alert">{error}</p>
          ) : null}

          {showStudentSection && !courseFull ? (
            <Button
              type="submit"
              fullWidth
              className="rounded-lg bg-sky-800 bg-none text-sm shadow-sm hover:bg-sky-800"
              disabled={submitting || swimmersLoading || Boolean(swimmersError) || resolvingCourse || !childIsValid() || !courseReady || slotBlocked}
            >
              {submitButtonLabel}
            </Button>
          ) : null}
          {showStudentSection && courseFull && resolvedCourse && resolvedCourse.status!=='cancelled' && resolvedCourse.status!=='completed' ? <div className="flex flex-col gap-2"><p className="text-sm text-slate-700">This Course has reached its enrollment limit.{resolvedCourse.waitlistEnabled?` You can join the waitlist for ${selectedSwimmer?.firstName ?? 'your student'}.`:' Contact the instructor to ask about availability.'}</p>{resolvedCourse.waitlistEnabled&&<><Button type="button" fullWidth disabled={waitlistBusy||mode!=='existing'||!selectedChildId||Boolean(swimmersError)} onClick={()=>{if(!user||!selectedChildId){setWaitlistError('Select a student already linked to your account before joining the waitlist.');return}setWaitlistBusy(true);setWaitlistError('');void joinCourseWaitlist(resolvedCourse.courseId,selectedChildId,waitlistRequestRef.current??(waitlistRequestRef.current=crypto.randomUUID())).then(result=>setWaitlistMessage(`Added to the waitlist at position ${result.position}.`)).catch(e=>setWaitlistError(formatAppError(e))).finally(()=>setWaitlistBusy(false))}}>{waitlistBusy?'Joining waitlist…':'Join waitlist'}</Button>{mode==='new'&&<p className="text-xs text-slate-600">Create a student profile first, then add them to the waitlist.</p>}{waitlistMessage&&<p role="status" className="text-sm font-semibold text-sky-800">{waitlistMessage} <button type="button" className="underline" onClick={()=>navigate(PARENT_WAITLIST_PATH)}>View my waitlists</button></p>}{waitlistError&&<p role="alert" className="text-sm text-red-800">{waitlistError}</p>}</>}</div> : null}
        </form>
      ) : null}

      {step === 'success' && successResult ? (
        <div className="flex flex-col gap-4">
          <div className="rounded-3xl border border-secondary/30 bg-secondary-container/30 p-6 text-center">
            <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-full bg-secondary text-on-secondary">
              <MaterialIcon name="check_circle" size={32} filled />
            </div>
            <h2 className="text-headline-md text-on-surface">You&apos;re in!</h2>
            <p className="mt-1 text-body-md text-on-surface-variant">
              {successResult.courseLabel}
            </p>
            <p className="mt-2 text-body-sm text-on-surface-variant">
              Course times and location are on your home screen.
            </p>
          </div>

          <Card className="divide-y divide-outline-variant/20 p-0 overflow-hidden">
            <dl className="flex flex-col">
              <div className="flex gap-3 px-4 py-3">
                <MaterialIcon name="person" size={20} className="mt-0.5 text-primary" />
                <div>
                  <dt className="text-label-sm text-on-surface-variant">Instructor</dt>
                  <dd className="text-body-md font-medium text-on-surface">{successResult.instructorName}</dd>
                </div>
              </div>
              <div className="flex gap-3 px-4 py-3">
                <MaterialIcon name="schedule" size={20} className="mt-0.5 text-primary" />
                <div>
                  <dt className="text-label-sm text-on-surface-variant">Schedule</dt>
                  <dd className="text-body-md font-medium text-on-surface">
                    {successResult.scheduleDetails || 'Ask your instructor for session times'}
                  </dd>
                </div>
              </div>
              {claimedDays !== null && slotStart ? (
                <div className="flex gap-3 px-4 py-3">
                  <MaterialIcon name="alarm" size={20} className="mt-0.5 text-primary" />
                  <div>
                    <dt className="text-label-sm text-on-surface-variant">Session time</dt>
                    <dd className="text-body-md font-medium text-on-surface">
                      {claimedDays.length > 0
                        ? `${formatTime12h(slotStart)} on ${weekdayListLabel(claimedDays)}`
                        : 'That time filled up just now — your instructor will choose a session time.'}
                    </dd>
                  </div>
                </div>
              ) : null}
              <div className="flex gap-3 px-4 py-3">
                <MaterialIcon name="location_on" size={20} className="mt-0.5 text-primary" />
                <div>
                  <dt className="text-label-sm text-on-surface-variant">Location</dt>
                  <dd className="text-body-md font-medium text-on-surface">
                    {successResult.location || 'Ask your instructor for the location'}
                  </dd>
                </div>
              </div>
            </dl>
          </Card>

          <p className="text-sm text-slate-600">Next, review course forms and waivers. Daily BUDS check-in appears on Today on session days.</p>
          <Button fullWidth onClick={() => navigate(parentSwimmerPath(successResult.childId, { tab: 'waivers' }))}>Review forms & waivers</Button>
          <Button variant="secondary" fullWidth onClick={onFinished}>Done</Button>
          <MoreActions label="More enrollment actions" items={[{ label: 'Enroll another child', icon: 'person_add', onSelect: resetFlow }]}/>
        </div>
      ) : null}
    </RoleFlowLayout>
  )
}
