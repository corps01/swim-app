import { useStudentWords, type StudentWords } from '../../contexts/useStudentWords'
import { scrollBehavior } from '../../lib/motion'
import { formatCalendarDateKey, timeZoneLabel } from '../../lib/timeZone/calendar'
import { scheduleFormValuesFromInput, scheduleInputFromFormValues } from '../../components/instructor/courseScheduleForm'
import { SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { useEffect, useState, type FormEvent } from 'react'
import { RoleFlowLayout } from '../../components/layout/RoleFlowLayout'
import { useAppPath } from '../../hooks/useAppPath'
import { instructorCourseDetailPath, instructorCourseTypesPath, instructorLocationsPath } from '../../lib/appNavigation'
import {
  CourseScheduleFormFields,
  type CourseScheduleFormSection,
  type CourseScheduleFormValues,
} from '../../components/instructor/CourseScheduleFormFields'
import { DiscardChangesPrompt } from '../../components/instructor/DiscardChangesPrompt'
import { useUnsavedWarning } from '../../components/instructor/useUnsavedWarning'
import { useAuth } from '../../hooks/useAuth'
import {
  fetchCourseScheduleRules,
  scheduleInputFromRules,
} from '../../lib/api/courseSchedule'
import { fetchInstructorCourse, updateInstructorCourseWithSchedule } from '../../lib/api/courses'
import { courseSlotCount, formatTimeRange12h, ISO_WEEKDAYS, parseSlotInterval, validateCourseSchedule } from '../../lib/courseSchedule'
import { courseMeetingDayCount } from '../../lib/courseSchedule'
import { estimateCourseTotal, isDefaultPaymentSchedule, validateCoursePaymentSchedule } from '../../lib/coursePaymentSchedule'
import { formatAppError } from '../../lib/errors'
import { money } from '../../lib/billing'
import { coursePick, setCoursePick } from '../../lib/coursePick'
import { fetchInstructorSwimmers } from '../../lib/api/instructorSwimmers'
import { AlertMessage, Button, MaterialIcon, Popup } from '../../components/ui'
import { placeLabel } from '../../lib/directions'
import { fetchCourseLocationId, fetchInstructorLocations, setCourseLocation, type InstructorLocation } from '../../lib/api/instructorLocations'
import { fetchCourseTypes } from '../../lib/api/courseTypes'
import type { CourseType } from '../../types/course'
import { formatDateOnlyForDisplay } from '../../lib/dateOnly'

type CourseEditTab = 'details' | 'schedule' | 'enrollment' | 'payment'
const courseEditTabs: { id: CourseEditTab; label: string; sections: CourseScheduleFormSection[] }[] = [
  { id: 'details', label: 'Details & Location', sections: ['details', 'location'] },
  { id: 'schedule', label: 'Schedule & Capacity', sections: ['schedule'] },
  { id: 'enrollment', label: 'Enrollment', sections: ['enrollment'] },
  { id: 'payment', label: 'Payment', sections: ['payment'] },
]

type SavedSeason = { start: string; end: string }

interface InstructorEditCoursePageProps {
  courseId: string
  onBack: () => void
}

export function InstructorEditCoursePage({ courseId, onBack }: InstructorEditCoursePageProps) {
  const words = useStudentWords()
  const { user } = useAuth()
  const instructorId = user?.id

  const [draft] = useState(() => {
    const state = window.history.state as { splashpass?: boolean; depth?: number; courseDraft?: { kind?: string; courseId?: string; name?: string; scheduleValues?: CourseScheduleFormValues; price?: string; paymentTermsNotes?: string | null; selectedLocationId?: string; selectedCourseTypeId?: string; focusLocation?: boolean; season?: SavedSeason } } | null
    return state?.splashpass && state.courseDraft?.kind === 'edit' && state.courseDraft.courseId === courseId ? { ...state.courseDraft, ...coursePick() } : undefined
  })
  const [name, setName] = useState(draft?.name ?? '')
  const [scheduleValues, setScheduleValues] = useState<CourseScheduleFormValues | null>(draft?.scheduleValues ?? null)
  const [price, setPrice] = useState<string>(draft?.price ?? '')
  const [paymentTermsNotes, setPaymentTermsNotes] = useState<string | null>(draft?.paymentTermsNotes ?? null)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [loading, setLoading] = useState(!draft?.scheduleValues)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedMessage, setSavedMessage] = useState<string | null>(null)
  const [locations, setLocations] = useState<InstructorLocation[]>([])
  const [locationsError, setLocationsError] = useState<string | null>(null)
  const [locationsLoading, setLocationsLoading] = useState(Boolean(instructorId))
  const [courseTypes, setCourseTypes] = useState<CourseType[]>([])
  const [courseTypesLoading, setCourseTypesLoading] = useState(Boolean(instructorId))
  const [courseTypesError, setCourseTypesError] = useState<string | null>(null)
  const { pathname, search, navigate, replace } = useAppPath()
  const [baseline, setBaseline] = useState<string | null>(null)
  const [savedSeason, setSavedSeason] = useState<SavedSeason | null>(draft?.season ?? null)
  /** Null until it is known. */
  const [studentCount, setStudentCount] = useState<number | null>(null)
  const [pendingNavigation, setPendingNavigation] = useState<(() => void) | null>(null)
  const snapshot = JSON.stringify([name, scheduleValues, price, paymentTermsNotes])
  const dirty = !loading && scheduleValues !== null && snapshot !== baseline
  useUnsavedWarning(dirty)
  function confirmNavigation(proceed: () => void) {
    if (dirty) setPendingNavigation(() => proceed)
    else proceed()
  }
  const requestBack = () => confirmNavigation(onBack)

  /** Keep the draft on this history entry too, so browser Back from a setup page restores it. */
  function leaveForSetup(path: string, focusLocation: boolean) {
    const courseDraft = { kind: 'edit', courseId, name, scheduleValues, price, paymentTermsNotes, focusLocation, season: savedSeason }
    window.history.replaceState({ ...(window.history.state ?? {}), splashpass: true, courseDraft }, '', window.location.href)
    navigate(path)
    window.history.replaceState({ ...(window.history.state ?? {}), courseDraft }, '', window.location.href)
  }
  const requestedTab = new URLSearchParams(search).get('tab')
  const activeTab: CourseEditTab = courseEditTabs.some(tab => tab.id === requestedTab) ? requestedTab as CourseEditTab : 'details'

  function selectTab(tab: CourseEditTab) {
    const params = new URLSearchParams(search)
    if (tab === 'details') params.delete('tab')
    else params.set('tab', tab)
    replace(`${pathname}${params.size ? `?${params}` : ''}`)
  }

  useEffect(() => {
    if (!instructorId) return
    let cancelled = false
    void fetchInstructorLocations(instructorId).then(rows => {
        if (cancelled) return
        setLocations(rows)
        setLocationsError(null)
        const selected = rows.find(location => location.id === draft?.selectedLocationId)
        if (selected) setScheduleValues(current => current ? { ...current, location: selected.name, locationId: selected.id } : current)
      }).catch(err => { if (!cancelled) setLocationsError(formatAppError(err)) }).finally(() => { if (!cancelled) setLocationsLoading(false) })
    return () => { cancelled = true }
  }, [instructorId, draft])

  useEffect(() => {
    if (!instructorId) return
    let cancelled = false
    void fetchCourseTypes(instructorId).then(rows => {
        if (cancelled) return
        setCourseTypes(rows)
        setCourseTypesError(null)
        const selected = rows.find(type => type.id === draft?.selectedCourseTypeId)
        if (selected) setScheduleValues(current => current ? { ...current, course_type_id: selected.id } : current)
      }).catch(err => { if (!cancelled) setCourseTypesError(formatAppError(err)) }).finally(() => { if (!cancelled) setCourseTypesLoading(false) })
    return () => { cancelled = true }
  }, [instructorId, draft])

  useEffect(() => {
    let cancelled = false
    void fetchInstructorSwimmers(courseId).then(rows => { if (!cancelled) setStudentCount(new Set(rows.map(row => row.childId)).size) }).catch(() => {})
    return () => { cancelled = true }
  }, [courseId])

  useEffect(() => {
    setCoursePick({})
    if (!draft) return
    const state = window.history.state
    if (state?.courseDraft) window.history.replaceState({ splashpass: true, depth: state.depth }, '', window.location.href)
    if (draft.focusLocation) requestAnimationFrame(() => document.getElementById('course-location-heading')?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' }))
  }, [draft])

  function addLocation() {
    const returnTo = `${window.location.pathname}${window.location.search}`
    leaveForSetup(instructorLocationsPath(returnTo), true)
  }

  function manageCourseTypes() {
    const returnTo = `${window.location.pathname}${window.location.search}`
    leaveForSetup(instructorCourseTypesPath(returnTo), false)
  }

  useEffect(() => {
    if (draft?.scheduleValues && loadAttempt === 0) return
    let cancelled = false
    async function load() {
      setLoading(true)
      setScheduleValues(null)
      setError(null)
      try {
        const courseRow = await fetchInstructorCourse(courseId)
        if (!courseRow || courseRow.instructor_id !== instructorId) {
          throw new Error('Course not found.')
        }
        const [rules, locationId] = await Promise.all([fetchCourseScheduleRules(courseId), fetchCourseLocationId(courseId)])
        const schedule = scheduleInputFromRules(rules)
        if (cancelled) return

        setName(courseRow.name)
        setPrice(courseRow.price == null ? '' : String(courseRow.price))
        setPaymentTermsNotes(courseRow.payment_terms_notes || null)
        const paymentSchedule = courseRow.payment_schedule
        const interval = parseSlotInterval(courseRow.slot_interval_minutes)
        const loadedValues: CourseScheduleFormValues = schedule
          ? { ...scheduleFormValuesFromInput({ ...schedule, slotIntervalMinutes: interval }, courseRow.location ?? '', courseRow.timezone), locationId, maxCapacity: courseRow.max_capacity, price: courseRow.price == null ? '' : String(courseRow.price), payment_schedule: paymentSchedule, course_type_id: courseRow.course_type_id }
          : {
            timezone: courseRow.timezone,
            maxCapacity: courseRow.max_capacity,
            location: courseRow.location ?? '',
            locationId,
            laneDetail: '',
            daysOfWeek: [],
            startTime: '16:00',
            endTime: '16:45',
            seasonStart: '',
            seasonEnd: '',
            slotIntervalMinutes: interval,
            price: courseRow.price == null ? '' : String(courseRow.price),
            payment_schedule: paymentSchedule,
            course_type_id: courseRow.course_type_id,
          }
        setScheduleValues(loadedValues)
        setSavedSeason({ start: loadedValues.seasonStart, end: loadedValues.seasonEnd })
        setBaseline(JSON.stringify([courseRow.name, loadedValues, courseRow.price == null ? '' : String(courseRow.price), courseRow.payment_terms_notes || null]))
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
  }, [courseId, instructorId, loadAttempt, draft])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setSavedMessage(null)

    if (!instructorId || !scheduleValues) return
    if (!name.trim()) {
      setError('Course name is required.')
      return
    }

    const schedule = scheduleInputFromFormValues(scheduleValues)
    const scheduleError = validateCourseSchedule(schedule, scheduleValues.maxCapacity)
    if (scheduleError) {
      setError(scheduleError)
      return
    }
    const numericPrice = price.trim() ? Number(price) : null
    if (numericPrice != null && (!Number.isFinite(numericPrice) || numericPrice < 0 || Math.abs(numericPrice * 100 - Math.round(numericPrice * 100)) > 0.000001)) { setError('Enter a nonnegative price with up to two decimal places.'); return }
    const estimate = estimateCourseTotal(numericPrice, courseMeetingDayCount(scheduleValues.daysOfWeek, scheduleValues.seasonStart, scheduleValues.seasonEnd))
    const paymentError = validateCoursePaymentSchedule(scheduleValues.payment_schedule, estimate.amount)
    if (paymentError) { setError(paymentError); return }

    setSubmitting(true)
    try {
      // First, so a location this course cannot use stops the save before anything changes.
      await setCourseLocation(courseId, scheduleValues.locationId ?? null)
      await updateInstructorCourseWithSchedule(courseId, {
        name,
        course_type_id: scheduleValues.course_type_id ?? null,
        timezone: scheduleValues.timezone,
        max_capacity: scheduleValues.maxCapacity,
        location: scheduleValues.location || null,
        price: numericPrice,
        currency: 'USD',
        payment_terms_notes: paymentTermsNotes,
        payment_schedule: scheduleValues.payment_schedule ? { ...scheduleValues.payment_schedule, totalAmount: estimate.amount, estimatedSessionCount: estimate.sessionCount } : null,
        schedule,
      })
      setBaseline(snapshot)
      setSavedSeason({ start: scheduleValues.seasonStart, end: scheduleValues.seasonEnd })
      setPendingNavigation(null)
      setSavedMessage('Course saved.')
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setSubmitting(false)
    }
  }

  const seasonWarning = scheduleValues && savedSeason && studentCount !== 0 ? seasonCut(savedSeason, scheduleValues, studentCount, words) : null

  return (
    <RoleFlowLayout
      title="Edit course"
      onBack={requestBack}
      confirmNavigation={confirmNavigation}
      backLabel="Back to course"
      variant="flow"
      wide
      wideContent
    >
      {loading ? (
        <SkeletonCards layout="course" count={1} label="Loading course…" />
      ) : !scheduleValues ? (
        <div className="flex flex-col items-start gap-3">
          <AlertMessage>{error ?? 'Could not load course.'}</AlertMessage>
          <Button type="button" variant="secondary" onClick={() => setLoadAttempt((value) => value + 1)}>Retry</Button>
        </div>
      ) : (
        <>
        {pendingNavigation ? <div className="mb-4"><DiscardChangesPrompt description="Your edits to this course have not been saved." onKeep={() => setPendingNavigation(null)} onDiscard={pendingNavigation} /></div> : null}
        <CourseEditWorkspace
          activeTab={activeTab}
          name={name}
          price={price}
          scheduleValues={scheduleValues}
          locations={locations}
          courseTypes={courseTypes}
          paymentTermsNotes={paymentTermsNotes ?? ''}
          submitting={submitting}
          seasonWarning={seasonWarning}
          error={error}
          savedMessage={savedMessage}
          onBack={requestBack}
          onSelectTab={selectTab}
          onSubmit={(event) => void handleSubmit(event)}
          onNameChange={setName}
          onScheduleChange={(patch) => setScheduleValues(current => current ? { ...current, ...patch } : current)}
          onPriceChange={setPrice}
          onPaymentTermsChange={(value) => setPaymentTermsNotes(value || null)}
          onAddLocation={addLocation}
          onManageCourseTypes={manageCourseTypes}
          locationsLoading={locationsLoading}
          locationsError={locationsError}
          courseTypesLoading={courseTypesLoading}
          courseTypesError={courseTypesError}
          onOpenSessions={() => navigate(instructorCourseDetailPath(courseId, { tab: 'schedule', from: 'courses' }))}
        />
        </>
      )}
    </RoleFlowLayout>
  )
}

/** What booked students lose when the season gets shorter. Past Sessions are not affected. */
function seasonCut(saved: SavedSeason, values: CourseScheduleFormValues, students: number | null, words: StudentWords): string | null {
  const { seasonStart: start, seasonEnd: end } = values
  let today = ''
  try { today = formatCalendarDateKey(new Date(), values.timezone) } catch { /* Saving reports an unknown time zone. */ }
  const cuts = [
    start > today && start > saved.start ? `before ${formatDateOnlyForDisplay(start)}` : '',
    end && (!saved.end || end < saved.end) && (!saved.end || saved.end >= today) ? `after ${formatDateOnlyForDisplay(end)}` : '',
  ].filter(Boolean)
  if (!cuts.length) return null
  const who = students === null ? `booked ${words.many}` : words.count(students)
  return `Sessions ${cuts.join(' and ')} will be removed for ${who}. Families will be told.`
}

function CourseEditWorkspace({
  activeTab,
  name,
  price,
  scheduleValues,
  locations,
  courseTypes,
  paymentTermsNotes,
  submitting,
  seasonWarning,
  error,
  savedMessage,
  onBack,
  onSelectTab,
  onSubmit,
  onNameChange,
  onScheduleChange,
  onPriceChange,
  onPaymentTermsChange,
  onAddLocation,
  onManageCourseTypes,
  locationsLoading,
  locationsError,
  courseTypesLoading,
  courseTypesError,
  onOpenSessions,
}: {
  activeTab: CourseEditTab
  name: string
  price: string
  scheduleValues: CourseScheduleFormValues
  locations: InstructorLocation[]
  courseTypes: CourseType[]
  paymentTermsNotes: string
  submitting: boolean
  /** Set when saving would take Sessions away from booked students. */
  seasonWarning: string | null
  error: string | null
  savedMessage: string | null
  onBack: () => void
  onSelectTab: (tab: CourseEditTab) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onNameChange: (name: string) => void
  onScheduleChange: (patch: Partial<CourseScheduleFormValues>) => void
  onPriceChange: (price: string) => void
  onPaymentTermsChange: (value: string) => void
  onAddLocation: () => void
  onManageCourseTypes: () => void
  locationsLoading: boolean
  locationsError: string | null
  courseTypesLoading: boolean
  courseTypesError: string | null
  onOpenSessions: () => void
}) {
  const words = useStudentWords()
  const selectedTab = courseEditTabs.find(tab => tab.id === activeTab) ?? courseEditTabs[0]
  const meetingDays = courseMeetingDayCount(scheduleValues.daysOfWeek, scheduleValues.seasonStart, scheduleValues.seasonEnd)
  const schedule = scheduleInputFromFormValues(scheduleValues)
  const timeSlotsPerDay = courseSlotCount(schedule)
  const courseTotal = estimateCourseTotal(price, meetingDays)
  const weekdayNames = ISO_WEEKDAYS.filter(day => scheduleValues.daysOfWeek.includes(day.value)).map(day => day.short)
  const dailyCapacities = scheduleValues.daysOfWeek.map(day => scheduleValues.capacityByDay?.[day] ?? 1)
  const capacitySummary = !scheduleValues.slotIntervalMinutes
    ? 'Whole Session'
    : new Set(dailyCapacities).size > 1 ? 'Varies by weekday' : `${dailyCapacities[0] ?? 1} per Session`
  const location = locations.find(row => row.id === scheduleValues.locationId)
  const courseType = courseTypes.find(row => row.id === scheduleValues.course_type_id)
  const seasonLabel = scheduleValues.seasonStart && scheduleValues.seasonEnd
    ? `${formatDateOnlyForDisplay(scheduleValues.seasonStart)} – ${formatDateOnlyForDisplay(scheduleValues.seasonEnd)}`
    : 'Season dates not set'
  const scheduleLabel = scheduleValues.startTime && scheduleValues.endTime
    ? `${formatTimeRange12h(scheduleValues.startTime, scheduleValues.endTime)} · ${scheduleValues.slotIntervalMinutes ? `${scheduleValues.slotIntervalMinutes}-minute Sessions` : 'whole Session'}`
    : 'Session times not set'
  const paymentCount = scheduleValues.payment_schedule?.stages.length ?? 1
  const paymentMethod = scheduleValues.payment_schedule?.kind === 'fixed' ? 'fixed amounts' : 'percentages'

  return <div className="flex flex-col gap-4 pb-10">
    <form id="course-edit-form" className="flex flex-col gap-4" onSubmit={onSubmit}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><p className="truncate font-semibold text-slate-900">{name.trim() || 'Untitled course'}</p></div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:shrink-0"><Button type="button" variant="secondary" onClick={onBack}>Back</Button>
          <Popup title="Shorten the season?" trigger={open => <Button type="submit" disabled={submitting} onClick={event => { if (seasonWarning) { event.preventDefault(); open() } }}>{submitting ? 'Saving…' : 'Save'}<MaterialIcon name="check" size={18}/></Button>}>
            {close => <div className="grid gap-4"><p className="text-sm text-slate-700">{seasonWarning}</p>
              <div className="flex flex-wrap gap-2"><Button type="button" onClick={close}>Keep editing</Button><Button type="button" variant="secondary" onClick={() => { close(); (document.getElementById('course-edit-form') as HTMLFormElement).requestSubmit() }}>Save shorter season</Button></div></div>}
          </Popup></div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-7">
          <div role="tablist" aria-label="Course editor sections" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:grid-cols-4">
            {courseEditTabs.map(tab => <button key={tab.id} type="button" role="tab" id={`course-edit-tab-${tab.id}`} aria-selected={activeTab===tab.id} aria-controls={`course-edit-panel-${tab.id}`} onClick={()=>onSelectTab(tab.id)} className={`min-h-11 rounded-lg px-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${activeTab===tab.id?'bg-white text-slate-900 shadow-sm':'text-slate-600 hover:text-slate-900'}`}>{tab.label}</button>)}
          </div>

          <div role="tabpanel" id={`course-edit-panel-${activeTab}`} aria-labelledby={`course-edit-tab-${activeTab}`} className="flex min-w-0 flex-col gap-4">
            <CourseScheduleFormFields
              showName name={name} onNameChange={onNameChange}
              values={scheduleValues} onChange={onScheduleChange}
              price={price} onPriceChange={onPriceChange}
              payment_terms_notes={paymentTermsNotes} onPaymentTermsChange={onPaymentTermsChange}
              locations={locations} locationsLoading={locationsLoading} locationsError={locationsError} onAddLocation={onAddLocation}
              courseTypes={courseTypes} courseTypesLoading={courseTypesLoading} courseTypesError={courseTypesError} onManageCourseTypes={onManageCourseTypes}
              compact visibleSections={selectedTab.sections}
            />
          </div>
          {error ? <AlertMessage>{error}</AlertMessage> : null}
          {savedMessage ? <p role="status" className="rounded-xl bg-slate-100 px-4 py-3 text-sm font-medium text-slate-900"><svg aria-hidden="true" className="saved-check mr-2 inline size-5" viewBox="0 0 24 24"><path d="M4 12l5 5L20 6" fill="none" stroke="currentColor" strokeWidth="3" pathLength="1" /></svg>{savedMessage}</p> : null}

          <button type="button" onClick={onOpenSessions} className="interactive-card flex min-h-14 w-full items-center gap-3 border-t border-border py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600"><MaterialIcon name="view_timeline" size={22}/></span>
            <span className="min-w-0 flex-1"><span className="block font-semibold text-slate-900">Sessions</span><span className="block text-sm text-slate-600">Assign {words.many} and share QR codes</span></span>
            <MaterialIcon name="chevron_right" size={22} className="shrink-0 text-slate-500"/>
          </button>
        </div>

        <aside aria-label="Live course summary" className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-20 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold text-slate-900">Live course summary</h2><span className="rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-900">{meetingDays == null ? 'Schedule estimate' : `${meetingDays} teaching days`}</span></div>
          <div className="rounded-2xl bg-surface-container-low p-card-padding">
            <div className="flex flex-wrap items-start justify-between gap-3 text-slate-900">
              <div className="min-w-0"><span className="inline-flex text-xs font-semibold text-slate-600">{courseType?.name ?? 'No Course type'}</span><p className="mt-1 break-words text-lg font-bold">{name.trim() || 'Untitled course'}</p></div>
              <div className="text-right"><p className="text-xl font-bold tabular-nums">{price.trim() && Number.isFinite(Number(price)) ? money(Number(price), 'USD') : 'Not set'}</p><p className="text-xs text-slate-600">per Session</p></div>
            </div>
            <div className="mt-4 flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-4">
                <SummaryFact label="Weekly schedule" value={weekdayNames.join(' · ') || 'Days not selected'} detail={scheduleLabel}/>
                <SummaryFact label="Season dates" value={seasonLabel} detail={meetingDays == null ? 'Add dates to estimate totals' : `${meetingDays} teaching days`}/>
              </div>
              <div><SummaryFact label="Location & time zone" value={scheduleValues.location || 'Location not selected'} detail={[location && placeLabel(location.address, location.city), scheduleValues.timezone && timeZoneLabel(scheduleValues.timezone)].filter(Boolean).join(' · ') || 'Timezone not set'}/></div>
              <div className="grid grid-cols-2 gap-4">
                <SummaryFact label="Session capacity" value={capacitySummary} detail={timeSlotsPerDay == null ? 'No individual time slots' : `${timeSlotsPerDay} time${timeSlotsPerDay===1?'':'s'} per selected day`}/>
                <SummaryFact label="Enrollment cap" value={scheduleValues.maxCapacity ? `Max ${scheduleValues.maxCapacity} ${words.many}` : 'No limit set'} detail="Across selected weekly days"/>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4"><div><p className="text-sm font-semibold text-slate-900">Estimated Course total</p><p className="mt-1 text-xs text-slate-600">{meetingDays == null ? 'Based on one Session until season dates are set' : `${courseTotal.sessionCount} teaching days × per-Session price`}</p></div><p className="text-lg font-bold tabular-nums text-slate-900">{money(courseTotal.amount, 'USD')}</p></div>
              <div>{isDefaultPaymentSchedule(scheduleValues.payment_schedule)
                ? <SummaryFact label="Payment schedule" value="Not set" detail="Families see the price only"/>
                : <SummaryFact label="Payment schedule" value={`${paymentCount} payment${paymentCount===1?'':'s'} · ${paymentMethod}`} detail={scheduleValues.payment_schedule?.stages[0]?.dueRule === 'enrollment' ? 'First payment due at enrollment' : 'Payment timing set in the Payment tab'}/>}</div>
              {paymentTermsNotes.trim() && <div><p className="text-xs font-semibold text-slate-600">Payment terms</p><p className="mt-1 break-words text-sm text-slate-700">{paymentTermsNotes}</p></div>}
            </div>
          </div>
        </aside>
      </div>
    </form>
  </div>
}

function SummaryFact({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <div className="min-w-0"><p className="text-xs font-semibold text-slate-600">{label}</p><p className="mt-1 break-words text-sm font-semibold text-slate-900">{value}</p>{detail && <p className="mt-1 break-words text-xs text-slate-600">{detail}</p>}</div>
}
