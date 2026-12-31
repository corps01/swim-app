import { useStudentWords } from '../../contexts/useStudentWords'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { RoleFlowLayout } from '../../components/layout/RoleFlowLayout'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { useParentSwimmers } from '../../hooks/useParentSwimmers'
import { getChildPhotoUrl, updateChildForParent, updateChildPhoto } from '../../lib/api/children'
import { ProfilePhotoEditor } from '../../components/account/ProfilePhotoEditor'
import { formatSeasonRangeLabel, parentEnrollmentTimeLabel } from '../../lib/courseSchedule'
import { parentBookingsPath } from '../../lib/familySchedule'
import { normalizeDateOnlyString } from '../../lib/dateOnly'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import {
  ageFromDateOfBirth,
  formatDateOfBirth,
  type SwimmerCourseEnrollment,
  type SwimmerRosterEntry,
} from '../../lib/swimmers'
import { AlertMessage, Button, Input, MaterialIcon } from '../../components/ui'

const NOTES_MAX = 300

interface EditSwimmerPageProps {
  childId: string
  onBack: () => void
  onSaved: () => void
  onSignOut: () => void
}

interface FormFields {
  firstName: string
  lastName: string
  dateOfBirth: string
  notes: string
}

function formFieldsFromSwimmer(swimmer: SwimmerRosterEntry): FormFields {
  return {
    firstName: swimmer.firstName,
    lastName: swimmer.lastName,
    dateOfBirth: normalizeDateOnlyString(swimmer.dateOfBirth),
    notes: swimmer.notes,
  }
}

const EMPTY_FORM: FormFields = {
  firstName: '',
  lastName: '',
  dateOfBirth: '',
  notes: '',
}

function EnrollmentSummary({ enrollments }: { enrollments: SwimmerCourseEnrollment[] }) {
  const active = enrollments.filter((row) => row.status === 'active' && row.courseId)
  if (active.length === 0) {
    return (
      <p className="text-body-sm text-on-surface-variant">
        Not enrolled in a course yet. Open Courses to find one or enter a course code.
      </p>
    )
  }

  return (
    <ul className="flex flex-col gap-2">
      {active.map((row) => {
        const seasonLabel = formatSeasonRangeLabel(row.seasonStart, row.seasonEnd)
        return (
          <li key={row.courseId} className="text-body-sm text-on-surface-variant">
            <p className="font-semibold text-on-surface">{row.courseName ?? 'Course'}</p>
            <p>Instructor: {row.instructorName ?? '—'}</p>
            <p>{parentEnrollmentTimeLabel(row)}</p>
            {seasonLabel ? <p>{seasonLabel}</p> : null}
          </li>
        )
      })}
    </ul>
  )
}

export function EditSwimmerPage({ childId, onBack, onSaved, onSignOut }: EditSwimmerPageProps) {
  const words = useStudentWords()
  const { user } = useAuth()
  const { navigate } = useAppPath()
  const { swimmers, loading, error: loadError, refresh } = useParentSwimmers(user?.id)

  const swimmer = useMemo(() => swimmers.find((row) => row.id === childId), [swimmers, childId])

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [notes, setNotes] = useState('')
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [pendingNavigation, setPendingNavigation] = useState<(() => void) | null>(null)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)

  const applyFormFields = useCallback((fields: FormFields) => {
    setFirstName(fields.firstName)
    setLastName(fields.lastName)
    setDateOfBirth(fields.dateOfBirth)
    setNotes(fields.notes)
    setDirty(false)
    setError(null)
  }, [])

  const resetFormFromSwimmer = useCallback(
    (source: SwimmerRosterEntry) => {
      applyFormFields(formFieldsFromSwimmer(source))
    },
    [applyFormFields],
  )

  const [sourceSwimmer, setSourceSwimmer] = useState<SwimmerRosterEntry>()
  if (sourceSwimmer !== swimmer) {
    setSourceSwimmer(swimmer)
    // A photo change or background refresh must not wipe what is being typed.
    if (!dirty) applyFormFields(swimmer ? formFieldsFromSwimmer(swimmer) : EMPTY_FORM)
    setAvatarUrl(swimmer?.avatarUrl ?? null)
  }

  const age = ageFromDateOfBirth(dateOfBirth)
  const notesCount = notes.length

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    setError(null)

    const normalizedDob = normalizeDateOnlyString(dateOfBirth)
    if (!firstName.trim() || !lastName.trim() || !normalizedDob) {
      setError('First name, last name, and a valid date of birth are required.')
      return
    }

    setSaving(true)
    try {
      await updateChildForParent(childId, {
        firstName,
        lastName,
        dateOfBirth: normalizedDob,
        notes: notes.slice(0, NOTES_MAX),
      })
      await refresh()
      setDirty(false)
      setToast('Profile saved.')
      onSaved()
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setSaving(false)
    }
  }

  async function handlePhoto(file: File | null) {
    try { const path = await updateChildPhoto(childId, file); setAvatarUrl(await getChildPhotoUrl(path)); await refresh() } catch (err) { setError(formatAppError(err)) }
  }

  function leaveEditor(proceed: () => void) {
    if (swimmer) {
      resetFormFromSwimmer(swimmer)
    } else {
      applyFormFields(EMPTY_FORM)
    }
    setPendingNavigation(null)
    proceed()
  }

  function confirmNavigation(proceed: () => void) {
    if (dirty) setPendingNavigation(() => proceed)
    else leaveEditor(proceed)
  }

  function requestBack() {
    confirmNavigation(onBack)
  }

  if (loading && !swimmer) {
    return (
      <RoleFlowLayout title={`Edit ${words.one}`} onBack={onBack} onSignOut={onSignOut} variant="flow">
        <SkeletonRows count={3} label="Loading profile…" />
      </RoleFlowLayout>
    )
  }

  if (!swimmer) {
    return (
      <RoleFlowLayout title={`Edit ${words.one}`} onBack={onBack} onSignOut={onSignOut} variant="flow">
        {loadError ? <AlertMessage>{parentErrorMessage(loadError)}</AlertMessage>
          : <p className="text-body-md text-on-surface-variant">{words.One} not found on your account.</p>}
        {loadError ? <Button type="button" className="mt-4" onClick={() => void refresh()}>Try again</Button>
          : <Button type="button" className="mt-4" onClick={onBack}>Go back</Button>}
      </RoleFlowLayout>
    )
  }

  const displayName = `${swimmer.firstName} ${swimmer.lastName}`

  return (
    <RoleFlowLayout title={`Edit ${words.one} profile`} onBack={requestBack} confirmNavigation={confirmNavigation} onSignOut={onSignOut} variant="flow">
      <div className="flex flex-col gap-4 pb-8">
        {dirty ? (
          <div className="flex items-center justify-between rounded-2xl bg-slate-100 px-3.5 py-3">
            <p className="flex items-center gap-2 text-label-md text-on-surface">
              <span className="size-2.5 animate-pulse rounded-full bg-amber-500" aria-hidden />
              Unsaved changes
            </p>
            <button
              type="button"
              className="text-label-sm font-bold text-tertiary"
              onClick={requestBack}
            >
              Discard
            </button>
          </div>
        ) : null}

        <div className="flex flex-col gap-3">
          <div>
            <ProfilePhotoEditor name={`${swimmer.firstName} ${swimmer.lastName}`} avatarUrl={avatarUrl} size="2xl" onChange={handlePhoto} />
          </div>
          <h2 className="text-headline-md text-on-surface">{displayName}</h2>
        </div>

        <form className="flex flex-col gap-6" onSubmit={(event) => void handleSave(event)}>
          <section className="flat-section flex flex-col gap-4">
            <h3 className="flex items-center gap-2 text-headline-sm text-on-surface">
              <MaterialIcon name="badge" size={22} className="text-primary" />
              Personal information
            </h3>
            <Input
              label="First name"
              value={firstName}
              onChange={(event) => {
                setDirty(true)
                setFirstName(event.target.value)
              }}
              required
            />
            <Input
              label="Last name"
              value={lastName}
              onChange={(event) => {
                setDirty(true)
                setLastName(event.target.value)
              }}
              required
            />
            <Input
              label="Date of birth"
              type="date"
              value={dateOfBirth}
              onChange={(event) => {
                setDirty(true)
                setDateOfBirth(normalizeDateOnlyString(event.target.value))
              }}
              required
            />
            {age != null ? (
              <p className="text-body-sm text-on-surface-variant">
                {age} years old · {formatDateOfBirth(dateOfBirth)}
              </p>
            ) : null}

            <div>
              <p className="text-label-sm font-bold text-primary">Enrolled courses</p>
              <div className="mt-2">
                <EnrollmentSummary enrollments={swimmer.enrollments} />
              </div>
              {swimmer.enrollments.some((row) => row.status !== 'inactive' && row.courseId) ? (
                <button type="button" className="min-h-11 text-left text-body-sm font-semibold text-action underline"
                  onClick={() => confirmNavigation(() => navigate(parentBookingsPath({ view: 'courses', childId })))}>
                  Change times or leave a course in My bookings
                </button>
              ) : null}
            </div>
          </section>

          <section className="flat-section flex flex-col gap-3">
            <h3 className="flex items-center gap-2 text-headline-sm text-on-surface">
              <MaterialIcon name="health_and_safety" size={22} className="text-tertiary" />
              Health notes
            </h3>
            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Medical &amp; equipment notes</span>
              <textarea
                rows={4}
                maxLength={NOTES_MAX}
                value={notes}
                onChange={(event) => {
                  setDirty(true)
                  setNotes(event.target.value)
                }}
                className="resize-none rounded-lg border border-slate-300 bg-surface p-3 text-body-md text-on-surface outline-none"
                placeholder="Allergies, goggles, accommodations…"
              />
              <span className="text-label-sm text-on-surface-variant">{notesCount} / {NOTES_MAX} characters</span>
            </label>
          </section>

          {error ? <p className="text-body-sm text-error" role="alert">{parentErrorMessage(error)}</p> : null}

          {pendingNavigation ? (
            <section
              className="rounded-2xl bg-slate-100 p-card-padding"
              aria-labelledby="discard-edits-title"
            >
              <h4 id="discard-edits-title" className="text-headline-sm text-slate-900">
                Discard unsaved changes?
              </h4>
              <p className="mt-1 text-body-md text-slate-600">
                Your edits to this {words.one} profile will be lost.
              </p>
              <div className="mt-4 flex flex-col gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  fullWidth
                  className="rounded-full bg-error text-on-error"
                  onClick={() => leaveEditor(pendingNavigation)}
                >
                  Discard edits
                </Button>
                <Button type="button" fullWidth className="rounded-lg" onClick={() => setPendingNavigation(null)}>
                  Keep editing
                </Button>
              </div>
            </section>
          ) : null}

          <Button type="submit" fullWidth className="h-14 rounded-lg" disabled={saving}>
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
          <Button type="button" variant="secondary" fullWidth className="rounded-lg" onClick={requestBack}>
            Cancel
          </Button>
        </form>
      </div>

      {toast ? (
        <div
          className="pointer-events-none fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] max-w-[90vw] left-1/2 z-50 -translate-x-1/2 rounded-full bg-on-surface px-4 py-2 text-label-sm text-surface-container-lowest shadow-lg"
          role="status"
        >
          {toast}
        </div>
      ) : null}
    </RoleFlowLayout>
  )
}
