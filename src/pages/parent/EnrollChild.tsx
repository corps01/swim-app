import { useStudentWords } from '../../contexts/useStudentWords'
import { createChildForParent } from '../../lib/api/children'
import { formatDateOnlyForDisplay } from '../../lib/dateOnly'
import { useEnrollmentSeason } from '../../hooks/useEnrollmentSeason'
import { EnrollmentSeasonPreview } from '../../components/enrollment/EnrollmentSeasonPreview'
import { SessionCapacityPreview } from '../../components/enrollment/SessionCapacityPreview'
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { ParentShell } from '../../components/navigation/ParentShell'
import { CourseContextBanner, CourseDetailRows } from '../../components/home/CourseContextBanner'
import { ChildDetailsStep } from '../../components/enrollment/ChildDetailsStep'
import { useAppPath } from '../../hooks/useAppPath'
import { parentSwimmerCoursePath, parentSwimmerPath, PARENT_COURSES_PATH, PARENT_WAITLIST_PATH } from '../../lib/appNavigation'
import { useAuth } from '../../hooks/useAuth'
import { useEnrollment } from '../../hooks/useEnrollment'
import { useParentSwimmers } from '../../hooks/useParentSwimmers'
import { fetchParentCourseInviteCode } from '../../lib/api/forms'
import type { SwimmerCourseEnrollment, SwimmerRosterEntry } from '../../lib/swimmers'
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
  readPendingInvite,
    setStoredPendingSlot,
} from '../../lib/pendingInvite'
import { fetchSlotOpenDays } from '../../lib/api/courseSlots'
import { formatTime12h, parentEnrollmentTimeLabel, tidyScheduleDays, weekdayListLabel } from '../../lib/courseSchedule'
import type { ChildEnrollmentDraft, EnrollChildResult } from '../../types/enrollment'
import { instantLabel } from '../../lib/scheduleText'
import type { ResolvedCourseInvite } from '../../types/course'
import { PolicyList } from '../../components/parent/schedule/PolicyList'
import { Button, Card, MaterialIcon, ProfileAvatar, StatusBadge } from '../../components/ui'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import { cn } from '../../lib/cn'
import { joinCourseWaitlist } from '../../lib/api/courseWaitlist'
import { SkeletonCards, SkeletonLine } from '../../components/ui/LoadingSkeleton'

const CourseDirectory = lazy(() => import('./discover/CourseDirectory').then(module => ({ default: module.CourseDirectory })))

const emptyChild: ChildEnrollmentDraft = {
  firstName: '',
  lastName: '',
  dateOfBirth: '',
  notes: '',
}

function enrollmentRequestKey(parentId: string, courseCode: string): string {
  return `splashpass:enrollment-request:${parentId}:${courseCode}`
}

/** Families outside the booking dates are refused, so say so before they fill anything in. */
function bookingWindowLabel({ bookingOpensAt, bookingClosesAt, timezone }: ResolvedCourseInvite): string {
  const now = Date.now(), at = (iso: string) => instantLabel(iso, timezone)
  if (bookingOpensAt && Date.parse(bookingOpensAt) > now) return `Booking opens ${at(bookingOpensAt)}.`
  if (bookingClosesAt && Date.parse(bookingClosesAt) <= now) return `Booking closed ${at(bookingClosesAt)}.`
  return ''
}

function agesLabel(min: number | null | undefined, max: number | null | undefined): string {
  if (min != null && max != null) return min === max ? `For age ${min}` : `For ages ${min} to ${max}`
  return min != null ? `For ages ${min} and up` : max != null ? `For ages up to ${max}` : ''
}

interface EnrollChildProps {
  onBack: () => void
  onFinished: () => void
}

export function EnrollChild({ onBack, onFinished }: EnrollChildProps) {
  const words = useStudentWords()
  const { user } = useAuth()
  const { navigate, search } = useAppPath()
  const { swimmers, loading: swimmersLoading, error: swimmersError, refresh: refreshSwimmers } = useParentSwimmers(user?.id)
  const { submitEnrollment, submitting, error, clearError } = useEnrollment()

  const initialInvite = useMemo(() => readPendingInvite(), [])
  const [inviteFromUrl] = useState(() => new URLSearchParams(window.location.search).has('invite') ? readInviteCodeFromLocation() : null)
  const invalidInvite = inviteFromUrl !== null && inviteFromUrl.length !== COURSE_CODE_LENGTH
  const initialCode = invalidInvite ? '' : inviteFromUrl ?? initialInvite?.code ?? ''
  const deepLinkInviteRef = useRef(initialCode)
  const [step, setStep] = useState<'form' | 'success'>('form')
  const [modeOverride, setModeOverride] = useState<'existing' | 'new' | null>(null)
  const [choosingSwimmerOverride, setChoosingSwimmer] = useState<boolean | null>(null)
  const requestedChildId = new URLSearchParams(window.location.search).get('childId')?.trim()
  const [chosenChildId, setSelectedChildId] = useState<string | null>(null)
  const [newChild, setNewChild] = useState<ChildEnrollmentDraft>(emptyChild)
  const [courseCode, setCourseCode] = useState(initialCode)
  const [codeDraft, setCodeDraft] = useState(initialCode)
  const [suggestionLoading, setSuggestionLoading] = useState<string | null>(null)
  const [suggestionError, setSuggestionError] = useState<string | null>(null)
  const [codeError, setCodeError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [successResult, setSuccessResult] = useState<EnrollChildResult | null>(null)
  const [resolvedCourse, setResolvedCourse] = useState<ResolvedCourseInvite | null>(null)
  const [codeRetry, setCodeRetry] = useState(0)
  const [resolvingCourse, setResolvingCourse] = useState(initialCode.length === COURSE_CODE_LENGTH)
  const [showCodeEntry, setShowCodeEntry] = useState(() => initialCode.length !== COURSE_CODE_LENGTH)
  const [codeExpanded, setCodeExpanded] = useState(invalidInvite)
  const studentPickerId = useId()
  const changeStudentRef = useRef<HTMLButtonElement>(null)
  const [inviteLinkHint, setInviteLinkHint] = useState<string | null>(invalidInvite ? 'That invite link was not valid. Enter the course code from your instructor.' : null)
  /** Session time from a session time invite link (`&slot=HHMM`), kept through sign-in. */
  const [slotStart, setSlotStart] = useState<string | null>(invalidInvite ? null : initialInvite?.slot ?? null)
  const [slotOpenDays, setSlotOpenDays] = useState<number[] | null>(null)
  const [slotError, setSlotError] = useState<string | null>(null)
  const [slotRetry, setSlotRetry] = useState(0)
  const enrollmentRequest = useRef<{ payload: string; id: string } | null>(null)
  const [slotChecking, setSlotChecking] = useState(false)
  const [waitlistBusy,setWaitlistBusy] = useState(false)
  const [waitlistMessage,setWaitlistMessage] = useState('')
  const [waitlistError,setWaitlistError] = useState('')
  const [claimedDays, setClaimedDays] = useState<number[] | null>(null)
  const submitLockRef = useRef(false)
  const waitlistRequestRef = useRef<string|null>(null)
  const waitlistChildRef = useRef<string | null>(null)

  useEffect(() => {
    if (invalidInvite) {
      clearInviteQueryParam()
      clearStoredPendingInviteCode()
    }
  }, [invalidInvite])

  const hasSwimmers = swimmers.length > 0
  const hasRequestedChild = swimmers.some(swimmer => swimmer.id === requestedChildId)
  const choosingSwimmer = choosingSwimmerOverride ?? (!showCodeEntry && !hasRequestedChild && swimmers.length > 1)
  const mode: 'existing' | 'new' = hasSwimmers ? (modeOverride ?? 'existing') : 'new'

  const selectedChildId = swimmers.some(row => row.id === chosenChildId)
    ? chosenChildId : hasRequestedChild ? requestedChildId : swimmers[0]?.id ?? null
  const isFirstChildFlow = !swimmersLoading && !swimmersError && !hasSwimmers
  const normalizedCourseCode = normalizeCourseCodeInput(courseCode)
  const courseReady = normalizedCourseCode.length === COURSE_CODE_LENGTH && Boolean(resolvedCourse)
  const showStudentSection = !swimmersLoading && !swimmersError && (courseReady || hasSwimmers)

  const [lookup, setLookup] = useState({ code: normalizedCourseCode, codeRetry })
  if (lookup.code !== normalizedCourseCode || lookup.codeRetry !== codeRetry) {
    setLookup({ code: normalizedCourseCode, codeRetry })
    setResolvingCourse(normalizedCourseCode.length === COURSE_CODE_LENGTH)
    setResolvedCourse(null)
  }

  useEffect(() => {
    if (normalizedCourseCode.length !== COURSE_CODE_LENGTH) return
    let cancelled = false
    void (async () => {
      try {
        const result = await resolveCourseByCode(normalizedCourseCode)
        if (cancelled) return
        setResolvedCourse(result)
        if (result) {
          setCodeError(null)
          setCodeExpanded(true)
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
          setCodeDraft('')
          setResolvedCourse(null)
          setShowCodeEntry(true)
          setCodeError(null)
          setCodeExpanded(true)
          setInviteLinkHint(
            'That invite link is no longer valid. Enter the course code from your instructor.',
          )
        } else {
          clearPendingInviteIfMatches(normalizedCourseCode)
          setCodeExpanded(true)
          setCodeError(COURSE_CODE_NOT_FOUND_MESSAGE)
        }
      } catch (err) {
        if (cancelled) return
        setResolvedCourse(null)
        setShowCodeEntry(true)
        setCodeExpanded(true)
        setCodeError(formatAppError(err))
      } finally {
        if (!cancelled) setResolvingCourse(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [normalizedCourseCode, codeRetry])

  const [slotLookup, setSlotLookup] = useState({ resolvedCourse, slotStart, slotRetry })
  if (slotLookup.resolvedCourse !== resolvedCourse || slotLookup.slotStart !== slotStart || slotLookup.slotRetry !== slotRetry) {
    setSlotLookup({ resolvedCourse, slotStart, slotRetry })
    setSlotOpenDays(null)
    setSlotChecking(Boolean(resolvedCourse && slotStart))
    setSlotError(null)
  }

  useEffect(() => {
    if (!resolvedCourse || !slotStart) return
    let cancelled = false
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
    setCodeDraft(invite)
    setResolvedCourse(null)
    setShowCodeEntry(invite.length !== COURSE_CODE_LENGTH)
    setCodeExpanded(false)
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
    setCodeExpanded(false)
    setResolvedCourse(null)
    setCourseCode('')
    setCodeDraft('')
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

  function lookUpCourse(code: string, slot: string | null = null) {
    const next = normalizeCourseCodeInput(code)
    setCodeDraft(next)
    setInviteLinkHint(null)
    if (next.length !== COURSE_CODE_LENGTH) {
      setCodeError('Enter the six-character course code.')
      return
    }

    setCodeError(null)
    setFormError(null)
    clearError()
    if (next !== deepLinkInviteRef.current || slot !== null) {
      clearInviteQueryParam()
      clearStoredPendingInviteCode()
      deepLinkInviteRef.current = ''
      setSlotStart(slot)
      setSlotOpenDays(null)
    }
    if (next === courseCode) setCodeRetry(value => value + 1)
    setCourseCode(next)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (showCodeEntry && !resolvingCourse && !suggestionLoading) {
      if (!codeExpanded) return
      lookUpCourse(codeDraft)
      return
    }
    if (alreadyIn || submitLockRef.current || swimmersLoading || swimmersError || resolvingCourse || !courseReady || slotBlocked || !preview.ready) return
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

    const normalizedCode = normalizedCourseCode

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

  const slotBlocked = Boolean(slotStart) && (slotChecking || slotOpenDays === null || slotOpenDays.length === 0)
  const seasonRequest = resolvedCourse && !showCodeEntry && !resolvingCourse && !slotBlocked
    ? { course: resolvedCourse.courseId, code: resolvedCourse.courseCode, start: slotStart,
        days: slotStart ? slotOpenDays ?? undefined : undefined }
    : null
  const preview = useEnrollmentSeason(seasonRequest, slotRetry)
  const courseFull = resolvedCourse?.status==='full' || resolvedCourse?.spotsLeft===0

  const selectedSwimmer = swimmers.find((swimmer) => swimmer.id === selectedChildId)

  const familyCourses = useMemo(() => {
    const courses = new Map<string, { course: SwimmerCourseEnrollment; students: SwimmerRosterEntry[] }>()
    for (const swimmer of swimmers) {
      for (const course of swimmer.enrollments) {
        if (!course.courseId || course.status === 'inactive') continue
        const key = `${course.courseId}:${course.status}`
        const existing = courses.get(key)
        if (!existing) courses.set(key, { course, students: [swimmer] })
        else if (!existing.students.some(student => student.id === swimmer.id)) existing.students.push(swimmer)
      }
    }
    return [...courses.values()]
  }, [swimmers])

  async function chooseSuggestedCourse(courseId: string) {
    setSuggestionLoading(courseId)
    setSuggestionError(null)
    try {
      const code = await fetchParentCourseInviteCode(courseId)
      if (!code) throw new Error('This course is no longer available. Ask your instructor for a current code.')
      lookUpCourse(code)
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
      return `Add ${words.one} and join course`
    }
    const courseName = resolvedCourse?.courseName
    if (childDisplayName && courseName) {
      return `Enroll ${childDisplayName} in ${courseName}`
    }
    if (courseName) return `Enroll in ${courseName}`
    return 'Confirm enrollment'
  }, [submitting, isFirstChildFlow, courseReady, childDisplayName, resolvedCourse?.courseName, words.one])

  // A student with single Sessions can still join, and one without a weekly time can still pick one.
  const enrolled = mode === 'existing' && resolvedCourse
    ? selectedSwimmer?.enrollments.find(row => row.courseId === resolvedCourse.courseId && row.status !== 'inactive' && !row.datedOnly) : undefined
  const hasTime = Boolean(enrolled && (enrolled.slotAssignments.length > 0 || enrolled.slotStartTime || enrolled.slotIntervalMinutes == null))
  const alreadyIn = hasTime || !slotStart ? enrolled : undefined

  async function joinFullCourse(courseId: string) {
    setWaitlistBusy(true)
    setWaitlistError('')
    try {
      // Keep a newly added student so a retry cannot create the profile twice.
      const childId = mode === 'existing' ? selectedChildId : waitlistChildRef.current ?? await createChildForParent({
        firstName: newChild.firstName, lastName: newChild.lastName, dateOfBirth: newChild.dateOfBirth, notes: newChild.notes ?? '',
      })
      if (!childId) throw new Error('Choose who to enroll first.')
      if (mode !== 'existing') waitlistChildRef.current = childId
      const result = await joinCourseWaitlist(courseId, childId, waitlistRequestRef.current ??= crypto.randomUUID())
      setWaitlistMessage(`You’re number ${result.position} on the waitlist.`)
    } catch (err) {
      setWaitlistError(formatAppError(err))
    } finally {
      setWaitlistBusy(false)
    }
  }

  const findingCourse = step === 'form' && showCodeEntry
  const loadingReview = step === 'form' && !showCodeEntry && (resolvingCourse || swimmersLoading)
  const formTitle = step === 'success' ? 'Joined course'
    : findingCourse ? selectedSwimmer && mode === 'existing' ? `Find a course for ${selectedSwimmer.firstName}` : 'Find a course'
    : isFirstChildFlow && courseReady ? `Add your ${words.one}`
    : courseReady ? 'Review enrollment' : 'Find a course'

  const formSubtitle = step === 'form' && courseReady && !alreadyIn
    ? isFirstChildFlow ? `Add the ${words.one}’s details to finish enrolling. This can be you or a family member.` : 'Review the course details, then confirm enrollment.'
    : undefined

  const showStudentPicker = showStudentSection && hasSwimmers && (choosingSwimmer || mode === 'new' || !selectedSwimmer)
  const showNewStudentFields = showStudentSection && mode === 'new' && (courseReady || !isFirstChildFlow)

  const familyPanel = familyCourses.length > 0 ? (
    <section aria-labelledby="family-courses" className="grid gap-3">
      <h2 id="family-courses" className="text-title-lg font-semibold">Family courses</h2>
      <ul className="flat-list">
        {familyCourses.map(({ course, students }) => {
          const courseId = course.courseId!
          const existingEnrollment = mode === 'existing' && selectedSwimmer?.enrollments.some(
            enrollment => enrollment.courseId === courseId && enrollment.status !== 'inactive',
          )
          const pending = course.status === 'pending'
          const studentId = students.find(student => student.id === selectedChildId)?.id ?? students[0].id
          const courseDetails = [course.instructorName, students.length === 1 && course.slotAssignments?.length ? parentEnrollmentTimeLabel(course) : tidyScheduleDays(course.scheduleDetails)].filter(Boolean).join(' · ')
          return (
            <li key={`${courseId}:${course.status}`}>
              <button
                type="button"
                disabled={resolvingCourse || Boolean(suggestionLoading)}
                onClick={() => {
                  if (pending || existingEnrollment) navigate(parentSwimmerCoursePath(studentId, courseId))
                  else void chooseSuggestedCourse(courseId)
                }}
                className="flex h-full min-h-11 w-full items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50"
              >
                <span className="grid min-w-0 flex-1 gap-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <strong className="break-words text-body-md">{course.courseName || 'Course'}</strong>
                    <StatusBadge tone={pending ? 'attention' : 'positive'}>{pending ? 'Pending' : 'Enrolled'}</StatusBadge>
                  </span>
                  <span className="text-body-sm text-on-surface-variant">
                    {students.map(student => `${student.firstName} ${student.lastName}`.trim()).join(', ')}
                  </span>
                  {courseDetails && <span className="text-body-sm text-on-surface-variant">{courseDetails}</span>}
                </span>
                <MaterialIcon name="chevron_right" size={20} />
              </button>
            </li>
          )
        })}
      </ul>
      {suggestionLoading && <p role="status" className="text-body-sm text-on-surface-variant">Looking up course…</p>}
      {suggestionError && <p role="alert" className="text-body-sm text-error">{parentErrorMessage(suggestionError)}</p>}
    </section>
  ) : null

  const content = (
    <div className={cn('mx-auto py-5', findingCourse ? 'max-w-6xl' : 'max-w-xl')}>
      {!loadingReview && formSubtitle && <p className="mb-4 text-body-sm text-on-surface-variant">{formSubtitle}</p>}
      {loadingReview ? <SkeletonCards count={2} layout="course" label="Loading enrollment review" /> : step === 'form' ? (
        <form onSubmit={(event) => void handleSubmit(event)} className="loaded-content flex w-full flex-col gap-4">
          {inviteLinkHint && <p role="status">{inviteLinkHint}</p>}
          {codeError && <p role="alert" className="text-error">{parentErrorMessage(codeError)}</p>}
          {courseReady && showStudentSection && (
            <section id="student-picker" aria-label={findingCourse ? 'Enrollment options' : words.One} className={cn('bg-surface-container', findingCourse && !new URLSearchParams(search).has('instructor') ? 'rounded-t-2xl' : 'rounded-2xl')}>
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 p-4">
                {showStudentSection && mode === 'existing' && selectedSwimmer ? (
                  <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-initial sm:gap-3">
                    <ProfileAvatar firstName={selectedSwimmer.firstName} lastName={selectedSwimmer.lastName} size="sm" />
                    <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 sm:flex-initial">
                      <span className="text-body-sm text-on-surface-variant">Enrolling {words.one}</span>
                      <strong className="min-w-0 break-words text-body-md font-semibold text-on-surface">{childDisplayName}</strong>
                    </div>
                    <button ref={changeStudentRef} type="button" aria-expanded={showStudentPicker} aria-controls={studentPickerId}
                      className="min-h-11 shrink-0 rounded-lg px-2 text-label-md font-semibold text-primary focus-visible:outline-2 focus-visible:outline-primary"
                      disabled={submitting} onClick={() => setChoosingSwimmer(!choosingSwimmer)}>Change</button>
                  </div>
                ) : (
                  <span className="text-body-sm text-on-surface-variant">
                    {swimmersLoading ? <SkeletonLine label={`Loading ${words.many}…`} />
                      : swimmersError ? `${words.One} details unavailable`
                      : findingCourse && !hasSwimmers ? `Choose a course, then add your ${words.one}.`
                      : mode === 'new' ? `Add ${words.one}` : `Choose ${words.one}`}
                  </span>
                )}
              </div>
              <div id={studentPickerId} hidden={!showStudentPicker && !showNewStudentFields}>
                <div className="grid gap-3 p-4 pt-0">
                  {showStudentPicker && (
                    <div role="group" aria-label={`${words.One} type`} className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                      <Button
                        type="button"
                        variant="secondary"
                        aria-pressed={mode === 'existing'}
                        className={cn('h-10 rounded-lg text-sm shadow-none', mode === 'existing' ? 'bg-white text-sky-800 shadow-sm' : 'bg-transparent text-slate-600')}
                        onClick={() => setModeOverride('existing')}
                      >
                        Existing {words.one}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        aria-pressed={mode === 'new'}
                        className={cn('h-10 rounded-lg text-sm shadow-none', mode === 'new' ? 'bg-white text-sky-800 shadow-sm' : 'bg-transparent text-slate-600')}
                        onClick={() => setModeOverride('new')}
                      >
                        New {words.one}
                      </Button>
                    </div>
                  )}

                  {showStudentSection && hasSwimmers && mode === 'existing' && (choosingSwimmer || !selectedSwimmer) ? (
                    <div>
                      <ul className={cn('flex gap-2', findingCourse ? 'flex-wrap' : 'flex-col')}>
                        {swimmers.map((swimmer) => {
                          const selected = selectedChildId === swimmer.id
                          return (
                            <li key={swimmer.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedChildId(swimmer.id)
                                  setChoosingSwimmer(false)
                                  changeStudentRef.current?.focus()
                                }}
                                aria-pressed={selected}
                                className={cn(
                                  'flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left transition-colors',
                                  selected
                                    ? 'bg-secondary-container text-on-secondary-container'
                                    : 'bg-surface-container-lowest hover:bg-surface-container-low',
                                )}
                              >
                                <ProfileAvatar firstName={swimmer.firstName} lastName={swimmer.lastName} size="md" />
                                <span>
                                  <span className="block text-sm font-semibold text-slate-900">
                                    {swimmer.firstName} {swimmer.lastName}
                                  </span>
                                  <span className="text-xs text-slate-500">
                                    Born {formatDateOnlyForDisplay(swimmer.dateOfBirth)}
                                  </span>
                                </span>
                                {selected ? <MaterialIcon name="check_circle" size={20} className="ml-auto text-sky-800" /> : null}
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  ) : showNewStudentFields ? (
                    <ChildDetailsStep
                      value={newChild}
                      onChange={(patch) => setNewChild((current) => ({ ...current, ...patch }))}
                      onContinue={() => undefined}
                      hideActions
                      showStepHeader={false}
                    />
                  ) : null}

                </div>
              </div>
            </section>
          )}

          {resolvedCourse && !showCodeEntry && !resolvingCourse ? (
            <button
              type="button"
              className="-mb-1 flex min-h-11 items-center gap-1 self-start rounded-lg text-body-sm font-semibold text-primary focus-visible:outline-2 focus-visible:outline-primary"
              onClick={handleChangeCourse}
            >
              Find a different course
            </button>
          ) : null}

          {resolvingCourse ? (
            findingCourse ? null : <p role="status" className="text-body-md text-on-surface-variant">Looking up course…</p>
          ) : resolvedCourse && !showCodeEntry ? (
            <CourseContextBanner
              accent={accentForCourse(resolvedCourse.courseId)}
              title={resolvedCourse.courseName}
              pill="Course confirmed"
            >
              <CourseDetailRows
                accent={accentForCourse(resolvedCourse.courseId)}
                schedule={
                  tidyScheduleDays(resolvedCourse.scheduleDetails) || 'Ask your instructor for session times'
                }
                location={resolvedCourse.location || 'Ask your instructor for the location'}
                courseTypeName={resolvedCourse.courseTypeName}
                instructor={resolvedCourse.instructorName}
                price={resolvedCourse.price}
                currency={resolvedCourse.currency}
                paymentTermsNotes={resolvedCourse.paymentTermsNotes}
                paymentSchedule={resolvedCourse.paymentSchedule}
              />
              {agesLabel(resolvedCourse.ageMin, resolvedCourse.ageMax) && <p className="mt-3 text-sm font-semibold text-slate-700">{agesLabel(resolvedCourse.ageMin, resolvedCourse.ageMax)}</p>}
              {bookingWindowLabel(resolvedCourse) && <p role="status" className="mt-3 text-sm font-semibold text-slate-700">{bookingWindowLabel(resolvedCourse)}</p>}
              {resolvedCourse.spotsLeft !== null && <p role="status" className="mt-3 text-sm font-semibold text-slate-700">{resolvedCourse.spotsLeft===0?'Course is full':`${resolvedCourse.spotsLeft} ${resolvedCourse.spotsLeft === 1 ? 'place' : 'places'} left in this course`}</p>}
            </CourseContextBanner>
          ) : null}

          {resolvedCourse && !courseFull && !hasTime && !showCodeEntry && !resolvingCourse ? <SessionCapacityPreview code={resolvedCourse.courseCode} refreshKey={slotRetry} onRefresh={() => setSlotRetry(n => n + 1)} selected={slotStart} onSelect={time => {
            if (!time) return joinWithoutSlot()
            if (time !== slotStart) {
              setSlotOpenDays(null)
              setSlotError(null)
              setSlotStart(time)
            }
          }} /> : null}
          {resolvedCourse && !hasTime && !showCodeEntry && !resolvingCourse && slotStart ? (
            slotError ? (
              <div role="alert"><p>{parentErrorMessage(slotError)}</p><Button type="button" onClick={() => setSlotRetry(n => n + 1)}>Retry session time</Button></div>
            ) : slotChecking ? (
              <p className="text-sm text-slate-500">Checking your session time…</p>
            ) : slotOpenDays && slotOpenDays.length > 0 ? (
              <div className="flex items-start gap-3 rounded-xl bg-slate-100 px-4 py-3">
                <MaterialIcon name="schedule" size={20} className="mt-0.5 shrink-0 text-emerald-700" />
                <div>
                  <p className="font-semibold text-slate-900">
                    Every week: {weekdayListLabel(slotOpenDays)} at {formatTime12h(slotStart)}
                  </p>
                  <p className="text-sm text-slate-600">This time is reserved once enrollment is complete.</p>
                </div>
              </div>
            ) : slotOpenDays ? (
              <div className="flex flex-col gap-2 rounded-xl bg-slate-100 px-4 py-3">
                <p className="text-sm text-slate-700">
                  The {formatTime12h(slotStart)} session time is already taken. Ask your instructor for a new link, or join
                  the course without a session time and your instructor will choose one.
                </p>
                <button
                  type="button"
                  onClick={joinWithoutSlot}
                  className="inline-flex h-9 items-center self-start rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 hover:bg-slate-50"
                >
                  Join without a session time
                </button>
              </div>
            ) : null
          ) : null}

          {seasonRequest && <EnrollmentSeasonPreview {...preview} />}
          {seasonRequest && resolvedCourse?.policy && <div className="grid gap-2"><h3 className="font-bold">Cancellation policy</h3><PolicyList policy={resolvedCourse.policy} /></div>}

          {codeError && courseReady ? (
            <Button type="button" variant="secondary" disabled={resolvingCourse} onClick={() => setCodeRetry(value => value + 1)}>Retry course lookup</Button>
          ) : null}
          {swimmersError ? (
            <div role="alert" className="flex flex-col gap-2 text-red-800">
              <p>{parentErrorMessage(swimmersError)}</p>
              <Button type="button" variant="secondary" onClick={() => void refreshSwimmers()}>Retry {words.many}</Button>
            </div>
          ) : null}

          {formError ? (
            <p className="text-body-sm text-error" role="alert">{parentErrorMessage(formError)}</p>
          ) : null}
          {error && !codeError && !formError ? (
            <p className="text-body-sm text-error" role="alert">{parentErrorMessage(error)}</p>
          ) : null}

          {showStudentSection && courseReady && alreadyIn && selectedSwimmer ? (
            <div className="flat-section grid justify-items-start gap-3">
              <p role="status" className="text-sm font-semibold text-on-surface">{alreadyIn.status === 'pending' ? `${childDisplayName}’s request is pending.` : `${childDisplayName} is already enrolled.`} {parentEnrollmentTimeLabel(alreadyIn)}</p>
              <Button type="button" fullWidth onClick={() => navigate(parentSwimmerCoursePath(selectedSwimmer.id, resolvedCourse!.courseId))}>Open course</Button>
            </div>
          ) : null}
          {showStudentSection && courseReady && !alreadyIn && !courseFull ? (
            <Button
              type="submit"
              fullWidth
              className="rounded-lg bg-primary bg-none text-sm !text-white shadow-sm hover:bg-primary-hover disabled:!text-white"
              disabled={submitting || swimmersLoading || Boolean(swimmersError) || resolvingCourse || !childIsValid() || !courseReady || slotBlocked || !preview.ready}
            >
              {submitButtonLabel}
            </Button>
          ) : null}
          {showStudentSection && !alreadyIn && courseFull && resolvedCourse && resolvedCourse.status !== 'cancelled' && resolvedCourse.status !== 'completed' ? (
            <div className="flat-section grid gap-3">
              <p className="text-sm text-on-surface">{resolvedCourse.waitlistEnabled
                ? 'This course is full. Join the waitlist and we’ll let you know if a place opens.'
                : 'This course is full. Ask your instructor about other times.'}</p>
              {resolvedCourse.waitlistEnabled && !waitlistMessage ? (
                <Button type="button" fullWidth disabled={waitlistBusy || !childIsValid() || Boolean(swimmersError)} onClick={() => void joinFullCourse(resolvedCourse.courseId)}>
                  {waitlistBusy ? 'Joining waitlist…' : `Join waitlist${childDisplayName ? ` for ${childDisplayName}` : ''}`}
                </Button>
              ) : null}
              {waitlistMessage ? <div role="status" className="grid gap-2"><p className="font-semibold text-slate-900">{waitlistMessage}</p>
                <Button type="button" variant="secondary" onClick={() => navigate(PARENT_WAITLIST_PATH)}>View my waitlists</Button></div> : null}
              {waitlistError ? <p role="alert" className="text-sm text-red-800">{parentErrorMessage(waitlistError)}</p> : null}
            </div>
          ) : null}
        </form>
      ) : null}

      {findingCourse && (
        <div>
          <Suspense fallback={<SkeletonCards count={2} label="Loading course discovery" />}>
            <CourseDirectory
              selectedChildId={selectedChildId}
              onChooseCourse={lookUpCourse}
              familyPanel={familyPanel}
            />
          </Suspense>
        </div>
      )}

      {step === 'success' && successResult ? (
        <div className="flex flex-col gap-4">
          <div className="text-center">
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
                    {tidyScheduleDays(successResult.scheduleDetails) || 'Ask your instructor for session times'}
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

          <p className="text-sm text-slate-600">Next, sign the course forms. On session days, the daily check-in appears on Today.</p>
          <Button fullWidth onClick={() => navigate(parentSwimmerPath(successResult.childId, { tab: 'waivers' }))}>Review forms & waivers</Button>
          <Button variant="secondary" fullWidth onClick={onFinished}>Done</Button>
          <Button variant="ghost" fullWidth onClick={resetFlow}>Enroll another {words.one}</Button>
        </div>
      ) : null}
    </div>
  )

  return (
    <ParentShell
      activePath={PARENT_COURSES_PATH}
      onNavigate={(path) => {
        clearStoredPendingInviteCode()
        clearInviteQueryParam()
        navigate(path)
      }}
      screenTitle={formTitle}
      onBack={step === 'success' ? undefined : handleExit}
      wideContent={findingCourse}
    >
      {content}
    </ParentShell>
  )
}
