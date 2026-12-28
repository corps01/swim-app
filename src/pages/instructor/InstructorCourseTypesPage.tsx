import { scheduleRequest } from '../../lib/scheduleRequest'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { useCallback, useEffect, useState } from 'react'
import { Button as CladdButton } from '@cladd-ui/react'
import { Input as CladdInput } from '@cladd-ui/react'
import { AlertMessage, Button, Card, MaterialIcon } from '../../components/ui'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { TEACHING_SETTINGS_PATH } from '../../lib/appNavigation'
import { deleteCourseType, fetchCourseTypes, saveCourseType } from '../../lib/api/courseTypes'
import { formatAppError } from '../../lib/errors'
import type { CourseType } from '../../types/course'

export function InstructorCourseTypesPage() {
  const { user } = useAuth()
  const instructorId = user?.id
  const { navigate, goBack } = useAppPath()
  const returnTo = new URLSearchParams(window.location.search).get('returnTo')
  const [types, setTypes] = useState<CourseType[]>([])
  const [editing, setEditing] = useState<CourseType | null>(null)
  const [name, setName] = useState('')
  const [nameValidationError, setNameValidationError] = useState<string>()
  const [duration, setDuration] = useState('')
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!instructorId) { setTypes([]); setLoading(false); return }
    setLoading(true)
    setError(null)
    try { setTypes(await fetchCourseTypes(instructorId)) } catch (err) { setError(formatAppError(err)) } finally { setLoading(false) }
  }, [instructorId])
  useEffect(() => scheduleRequest(load), [load])

  function start(type?: CourseType) {
    setEditing(type ?? null)
    setName(type?.name ?? '')
    setNameValidationError(undefined)
    setDuration(type?.duration_minutes ? String(type.duration_minutes) : '')
    setNotes(type?.notes ?? '')
    setError(null)
  }

  async function save() {
    if (!user?.id || busy) return
    setBusy(true)
    setError(null)
    try {
      const saved = await saveCourseType({
        id: editing?.id,
        instructor_id: user.id,
        name,
        duration_minutes: duration ? Number(duration) : null,
        notes,
      })
      if (returnTo && !editing) {
        const state = window.history.state as { courseDraft?: Record<string, unknown> } | null
        navigate(returnTo)
        window.history.replaceState({ ...(window.history.state ?? {}), courseDraft: { ...state?.courseDraft, selectedCourseTypeId: saved.id } }, '', window.location.href)
        return
      }
      start()
      await load()
    } catch (err) { setError(formatAppError(err)) } finally { setBusy(false) }
  }

  async function remove(type: CourseType) {
    if (!user?.id || busy) return
    setBusy(true)
    setError(null)
    try {
      await deleteCourseType(type.id, user.id)
      if (editing?.id === type.id) start()
      await load()
    } catch (err) {
      setError(formatAppError(err))
    } finally { setBusy(false) }
  }

  return <InstructorShell activeTab="account" instructorName={user?.fullName ?? 'Instructor'} onNavigate={navigate} screenTitle="Course types" onBack={() => returnTo ? goBack(returnTo) : goBack(TEACHING_SETTINGS_PATH)}>
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-margin-screen pb-10 pt-4">
      <div><h2 className="text-xl font-bold text-on-surface">Course types</h2><p className="mt-1 text-sm text-on-surface-variant">Create reusable labels such as Full Session / ISR, Refresher, or Maintenance. A type can suggest a default Session length.</p></div>
      {error ? <AlertMessage>{error}</AlertMessage> : null}
      <Card variant="outline" className="gap-4 p-4 sm:p-5">
        <div><h2 className="text-lg font-bold">{editing ? 'Edit Course type' : 'Add Course type'}</h2><p className="mt-1 text-sm text-on-surface-variant">Names are private to your instructor account.</p></div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="course-type-name" className="text-label-md text-on-surface">Course type name</label>
          <CladdInput inputId="course-type-name" placeholder="Full Session / ISR" required maxLength={80} value={name} onChange={setName} onBlur={event => {
            if (event.currentTarget.validity.valid) {
              setNameValidationError(undefined)
            } else if (event.currentTarget.validity.valueMissing) {
              setNameValidationError('Course type name is required.')
            } else {
              setNameValidationError('Check this field.')
            }
          }} valid={!nameValidationError} errorMessage={nameValidationError} />
        </div>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-on-surface" htmlFor="course-type-duration">Default Session length <span className="font-normal text-on-surface-variant">Optional</span>
          <select id="course-type-duration" value={duration} onChange={event => setDuration(event.target.value)} className="h-12 w-full rounded-lg border border-slate-300 bg-surface-container-lowest px-4 text-body-md font-normal text-on-surface">
            <option value="">No default</option>{Array.from({ length: 12 }, (_, index) => (index + 1) * 5).map(minutes => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-on-surface">Notes <span className="font-normal text-on-surface-variant">Optional</span><textarea rows={3} maxLength={500} value={notes} onChange={event => setNotes(event.target.value)} placeholder="A short internal reminder about this Course type" className="min-h-24 w-full rounded-lg border border-slate-300 bg-white p-3 font-normal" /></label>
        <div className="flex flex-wrap gap-2"><CladdButton type="button" variant="solid-fill" multiline className="min-h-11 bg-primary !text-white hover:bg-primary-hover disabled:opacity-50 disabled:!text-white" disabled={busy || !name.trim()} onClick={() => void save()}>{busy ? 'Saving…' : editing ? 'Save Course type' : 'Add Course type'}</CladdButton>{editing ? <CladdButton type="button" variant="solid" className="min-h-11" onClick={() => start()}>Cancel</CladdButton> : null}</div>
      </Card>
      <section aria-label="Saved Course types">
        <h2 className="mb-2 text-lg font-semibold text-on-surface">Saved Course types · {types.length}</h2>
        {loading ? <SkeletonRows count={1} label="Loading Course types…" /> : error ? null : types.length ? <div className="grid gap-2">{types.map(type => <Card key={type.id} variant="outline" className="gap-2 p-3"><div className="flex min-w-0 items-start gap-3"><span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-fixed/60 text-primary"><MaterialIcon name="category" size={20} /></span><div className="min-w-0 flex-1"><h3 className="font-semibold text-on-surface">{type.name}</h3><p className="text-sm text-on-surface-variant">{type.duration_minutes ? `${type.duration_minutes} minute default` : 'No Session length default'}{type.notes ? ` · ${type.notes}` : ''}</p></div><div className="flex shrink-0 gap-1"><Button size="sm" variant="secondary" onClick={() => start(type)}>Edit</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirmRemove(type.id)}>Remove</Button></div></div>{confirmRemove === type.id ? <div role="group" aria-label={`Confirm removing ${type.name}`} className="rounded-xl bg-error-container/40 p-3"><p className="text-sm text-on-error-container">Remove {type.name}? It will no longer be available when you create or edit a Course.</p><div className="mt-2 flex flex-wrap gap-2"><Button size="sm" variant="secondary" disabled={busy} onClick={() => setConfirmRemove(null)}>Keep type</Button><Button size="sm" className="bg-error text-on-error hover:bg-error/90" disabled={busy} onClick={() => void remove(type).then(() => setConfirmRemove(null))}>{busy ? 'Removing…' : 'Remove type'}</Button></div></div> : null}</Card>)}</div> : <p className="rounded-xl bg-surface-container-low p-4 text-sm text-on-surface-variant">No saved Course types yet. Add one above.</p>}
        {error ? <CladdButton type="button" variant="solid" className="min-h-11" onClick={() => void load()}>Retry</CladdButton> : null}
      </section>
    </div>
  </InstructorShell>
}
