import { useStudentWords } from '../../contexts/useStudentWords'
import { SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import {
  fetchSessionDeckCourse,
  fetchSessionDeckSwimmers,
  fetchSwimmerDateOfBirth,
} from '../../lib/api/sessionDeck'
import { tidyScheduleDays } from '../../lib/courseSchedule'
import { fetchInstructorSessions } from '../../lib/api/schedule'
import { fetchInstructorSwimmers } from '../../lib/api/instructorSwimmers'
import {
  INSTRUCTOR_PROGRESS_QUEUE_PATH,
  instructorProgressLogPath,
  instructorProgressLogReturnPath,
  parseInstructorProgressLogSearch,
} from '../../lib/appNavigation'
import { isCalendarDateKey } from '../../lib/timeZone/calendar'
import { DiscardChangesPrompt } from '../../components/instructor/DiscardChangesPrompt'
import { ProgressPhoto } from '../../components/instructor/ProgressPhoto'
import { ProgressQueueList } from '../../components/instructor/ProgressQueueList'
import { useUnsavedWarning } from '../../components/instructor/useUnsavedWarning'
import { useOnline } from '../../hooks/useOnline'
import { useProgressQueue } from '../../hooks/useProgressQueue'
import { compressProgressPhoto } from '../../lib/api/uploadProgressPhoto'
import { formatAppError } from '../../lib/errors'
import { isNetworkError } from '../../lib/network'
import { MAX_PHOTOS, cacheRoster, cachedRoster, discardNote, dropUpload, findDraft, listNotes, postDirectly, postErrorText, queueDraft, saveDraft, syncOutbox, type CachedRoster, type OutboxNote, type OutboxPhoto } from '../../lib/progressOutbox'
import { ageFromDateOfBirth } from '../../lib/swimmers'
import { PROGRESS_ALL_QUICK_TAGS, appendQuickTagToNote } from '../../lib/progressLogTags'
import { AlertMessage, Button, MaterialIcon, Popup, ProfileAvatar, SectionCard } from '../../components/ui'
import { ActionButton } from '../../components/ui/ActionButton'
import { CheckboxField } from '../../components/ui/CheckboxField'
import { cn } from '../../lib/cn'

function shortName(first: string, last: string) {
  return `${first} ${last.charAt(0)}.`
}

const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

export function InstructorProgressLogPage() {
  const words = useStudentWords()
  const { search, replace, goBack, navigate } = useAppPath()
  const { user } = useAuth()
  const { childId, courseId, date, from } = parseInstructorProgressLogSearch(search)
  const returnPath = instructorProgressLogReturnPath(search)

  const ownerId = user?.id ?? null
  const online = useOnline()
  const queue = useProgressQueue()
  const [roster, setRoster] = useState<CachedRoster | null>(null)
  const [dateOfBirth, setDateOfBirth] = useState<string | null>(null)
  const [loadingMeta, setLoadingMeta] = useState(true)

  const [draftId, setDraftId] = useState<string>(() => crypto.randomUUID())
  const [note, setNote] = useState('')
  const [photoConsent, setPhotoConsent] = useState(false)
  const [photos, setPhotos] = useState<OutboxPhoto[]>([])
  const [restoring, setRestoring] = useState(true)
  const [preparing, setPreparing] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [toast, setToast] = useState<{ title: string; text: string } | null>(null)

  const [pendingLeave, setPendingLeave] = useState<{ proceed: () => void; switchingStudent?: boolean } | null>(null)
  const hasDraft = Boolean(note.trim()) || photos.length > 0
  // A draft on the device survives leaving; only one that could not be saved is at risk.
  const atRisk = hasDraft && saveError !== null
  useUnsavedWarning(atRisk)

  const deckSwimmers = courseId ? roster?.students ?? [] : []
  const activeSwimmer = roster?.students.find(row => row.childId === childId)
  const [draftName, setDraftName] = useState('')
  const displayName = activeSwimmer ? `${activeSwimmer.firstName} ${activeSwimmer.lastName}`.trim() : draftName || words.One

  // Read by saves that finish after the screen has moved on.
  const form = useRef<OutboxNote | null>(null)
  const dirty = useRef(false), stored = useRef(false), saves = useRef(Promise.resolve(true)), sending = useRef(false)
  useEffect(() => {
    form.current = ownerId && childId ? {
      id: draftId, ownerId, childId, courseId, date, studentName: displayName, courseName: roster?.courseName ?? '', note, photos, photoConsent,
      state: 'draft', error: null, posting: false, maybePosted: false, tries: 0, nextTryAt: null, writtenAt: 0, updatedAt: 0,
    } : null
  })

  const age = dateOfBirth ? ageFromDateOfBirth(dateOfBirth) : null

  /** Write the form to the device. Resolves to false when it could not be stored. */
  const flush = useCallback(() => saves.current = saves.current.then(async () => {
    const draft = form.current
    if (!draft || !dirty.current) return stored.current || !dirty.current
    dirty.current = false
    try {
      if (!draft.note.trim() && !draft.photos.length) {
        if (stored.current) await discardNote(draft.ownerId, draft.id)
        stored.current = false
        setSaved(false)
      } else if (await saveDraft(draft, stored.current)) {
        stored.current = true
        setSaved(true)
      } else {
        // Sent or discarded in another tab: what is still on this screen becomes its own draft.
        const id = crypto.randomUUID()
        stored.current = await saveDraft({ ...draft, id, photos: draft.photos.map(photo => ({ ...photo, path: null })) }, false)
        setPhotos(list => list.map(photo => ({ ...photo, path: null })))
        setDraftId(id)
        form.current = { ...draft, id }
      }
      setSaveError(null)
      return true
    } catch (problem) {
      dirty.current = true
      setSaveError(formatAppError(problem))
      return false
    }
  }), [])

  useEffect(() => {
    if (!ownerId || !childId) return
    let current = true
    findDraft(ownerId, childId, courseId).then(draft => {
      if (!current || !draft) return
      stored.current = true
      setDraftId(draft.id); setNote(draft.note); setPhotos(draft.photos); setPhotoConsent(draft.photoConsent); setDraftName(draft.studentName)
      setSaved(true)
    }, () => undefined).finally(() => { if (current) setRestoring(false) })
    return () => { current = false }
  }, [ownerId, childId, courseId])

  useEffect(() => {
    if (!dirty.current) return
    const timer = setTimeout(() => void flush(), 400)
    return () => clearTimeout(timer)
  }, [note, photos, photoConsent, flush])

  useEffect(() => {
    const leave = () => { if (!sending.current) void flush() }
    document.addEventListener('visibilitychange', leave)
    window.addEventListener('pagehide', leave)
    return () => {
      document.removeEventListener('visibilitychange', leave)
      window.removeEventListener('pagehide', leave)
      leave()
    }
  }, [flush])

  function edit(change: () => void) {
    dirty.current = true
    setSaved(false)
    setError(null)
    setPhotoError(null)
    change()
  }

  function resetForm() {
    dirty.current = stored.current = false
    setDraftId(crypto.randomUUID()); setNote(''); setPhotos([]); setPhotoConsent(false); setSaved(false); setSaveError(null)
  }

  useEffect(() => {
    if (!childId || !ownerId) return
    let current = true
    async function loadMeta(owner: string, child: string) {
      let known = await cachedRoster(owner, courseId, date).catch(() => null)
      if (!current) return
      if (known) { setRoster(known); setLoadingMeta(false) }
      if (!online && known) return
      try {
        if (courseId) {
          const day = isCalendarDateKey(date) ? date : null
          const [meta, swimmers, sessions] = await Promise.all([fetchSessionDeckCourse(courseId), fetchSessionDeckSwimmers(courseId, date), day ? fetchInstructorSessions(day, day, courseId) : []])
          const booked = sessions.filter(row => !row.cancelled).flatMap(row => row.students).map(row => ({ childId: row.id, firstName: row.first_name, lastName: row.last_name }))
          const chosen = swimmers.find(row => row.childId === child)
          known = {
            courseName: meta?.name ?? '', schedule: tidyScheduleDays(meta?.scheduleDetails) || meta?.location?.trim() || '',
            // Everyone booked that day, one-time students included, plus the student this log is for.
            students: !booked.length ? swimmers : [...new Map([...booked, ...(chosen ? [chosen] : [])].map(row => [row.childId, row])).values()],
          }
        } else known = { courseName: '', schedule: '', students: await fetchInstructorSwimmers() }
        known = { ...known, students: known.students.map(({ childId: id, firstName, lastName }) => ({ childId: id, firstName, lastName })) }
        if (!current) return
        setRoster(known)
        void cacheRoster(owner, courseId, date, known).catch(() => undefined)
        const born = await fetchSwimmerDateOfBirth(child)
        if (current) setDateOfBirth(born)
      } catch (err) {
        if (current && !isNetworkError(err)) setError(formatAppError(err))
      } finally {
        if (current) setLoadingMeta(false)
      }
    }
    void loadMeta(ownerId, childId)
    return () => { current = false }
  }, [childId, courseId, date, ownerId, online])

  function leaveLog() {
    goBack(returnPath)
  }

  function confirmNavigation(proceed: () => void) {
    if (atRisk) setPendingLeave({ proceed })
    else proceed()
  }

  function requestLeave() {
    confirmNavigation(leaveLog)
  }

  function requestSwimmer(nextChildId: string) {
    if (nextChildId === childId) return
    if (atRisk) setPendingLeave({ proceed: () => selectSwimmer(nextChildId), switchingStudent: true })
    else selectSwimmer(nextChildId)
  }

  function selectSwimmer(nextChildId: string) {
    replace(
      instructorProgressLogPath({
        childId: nextChildId,
        courseId,
        date,
        from: from === 'swimmers' || from === 'student' ? from : undefined,
        returnTo: new URLSearchParams(search).get('returnTo') ?? undefined,
      }),
    )
  }

  async function addPhotos(files: File[]) {
    if (!files.length || preparing) return
    const room = MAX_PHOTOS - photos.length, chosen = files.slice(0, room), added: OutboxPhoto[] = []
    let problem = files.length > room ? `Only ${MAX_PHOTOS} photos fit in one note, so ${files.length - room} ${files.length - room === 1 ? 'was' : 'were'} left out.` : null
    setPreparing(true)
    for (const file of chosen) {
      try { added.push({ id: crypto.randomUUID(), name: file.name, blob: await compressProgressPhoto(file), path: null }) } catch { problem = `“${file.name}” couldn’t be read as a photo.` }
    }
    setPreparing(false)
    // Permission was given for the photos chosen before.
    if (added.length) edit(() => { setPhotos(list => [...list, ...added]); setPhotoConsent(false) })
    setPhotoError(problem)
  }

  function removePhoto(photo: OutboxPhoto) {
    if (photo.path && form.current) void dropUpload(form.current, photo.path).catch(() => undefined)
    edit(() => setPhotos(list => list.filter(item => item.id !== photo.id)))
  }

  async function discardDraft() {
    if (!ownerId) return
    try {
      dirty.current = false
      await saves.current
      if (stored.current) await discardNote(ownerId, draftId)
      resetForm()
    } catch (problem) { setError(formatAppError(problem)) }
  }

  async function handleSubmit() {
    if (!ownerId || !childId || !canSubmit || toast || sending.current) return
    const here = window.location.href
    sending.current = true
    setSubmitting(true)
    setError(null)
    try {
      let result: OutboxNote | undefined
      dirty.current = true
      const kept = await flush()
      const draft = form.current!
      if (kept && await queueDraft(ownerId, draft.id)) {
        await Promise.race([syncOutbox(true), wait(navigator.onLine ? 10_000 : 300)])
        result = (await listNotes(ownerId)).find(row => row.id === draft.id)
      } else {
        // This device cannot hold the note, so it is only cleared once the server has it.
        try { await postDirectly(draft, next => setPhotos(next.photos)) } catch (problem) { setError(postErrorText(draft, problem)); return }
      }
      resetForm()
      setPendingLeave(null)
      // The reason and the choices are in the list above the form.
      if (result?.state === 'failed') { window.scrollTo({ top: 0 }); return }
      const currentIndex = deckSwimmers.findIndex((row) => row.childId === childId)
      const nextSwimmer = from === 'deck' && currentIndex >= 0 ? deckSwimmers[currentIndex + 1] : undefined
      const waiting = result && result.state !== 'synced'
      // Saved either way. Someone who already moved to another screen stays there.
      if (window.location.href !== here) return
      setToast({
        title: waiting ? 'Saved on this device' : 'Update posted',
        text: [waiting ? 'It will be sent when you’re connected.' : 'Linked parents can see it now.', nextSwimmer ? `Next: ${nextSwimmer.firstName}.` : ''].filter(Boolean).join(' '),
      })
      window.setTimeout(() => {
        setToast(null)
        if (window.location.href !== here) return
        if (nextSwimmer) selectSwimmer(nextSwimmer.childId)
        else leaveLog()
      }, waiting ? 2000 : 1200)
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      sending.current = false
      setSubmitting(false)
    }
  }

  const courseSubtitle = roster?.courseName || (courseId ? 'Course session' : '')
  const scheduleLine = roster?.schedule ?? ''
  const mine = queue.unsent.filter(row => row.childId === childId), others = queue.unsent.length - mine.length

  const canSubmit = hasDraft && !submitting && !restoring && !preparing && (!photos.length || photoConsent)

  if (!childId) {
    return (
      <InstructorShell
        activeTab={courseId ? 'courses' : 'swimmers'}
        onNavigate={navigate}
        instructorName={user?.fullName ?? 'Instructor'}
        screenTitle={`Log ${words.one} progress`}
        onBack={leaveLog}
      >
        <div className="flex min-h-64 flex-col items-center justify-center gap-3 px-margin-screen">
          <p className="text-body-md text-on-surface-variant">Choose from your {words.many} to log progress.</p>
          <Button type="button" variant="secondary" className="rounded-lg" onClick={leaveLog}>
            Go to {words.many}
          </Button>
        </div>
      </InstructorShell>
    )
  }

  return (
    <InstructorShell
      activeTab={courseId ? 'courses' : 'swimmers'}
      onNavigate={navigate}
      instructorName={user?.fullName ?? 'Instructor'}
      screenTitle={`Log ${words.one} progress`}
      onBack={requestLeave}
      confirmNavigation={confirmNavigation}
    >
      <div className="mx-auto w-full max-w-lg flex-1 px-margin-screen pb-44 pt-5">
        {pendingLeave ? <DiscardChangesPrompt
          title={pendingLeave.switchingStudent ? 'Discard this draft and switch?' : 'Discard this draft?'}
          description={`This device couldn’t save your note${photos.length ? ' and photos' : ''} for ${displayName}. Leaving deletes it.`}
          confirmLabel="Discard draft"
          onKeep={() => setPendingLeave(null)}
          onDiscard={() => { dirty.current = false; pendingLeave.proceed() }}
        /> : null}
        <section className="pb-4">
          <div className="flex flex-col gap-3 rounded-2xl bg-surface-container-low p-card-padding">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="relative shrink-0">
                  <ProfileAvatar
                    firstName={activeSwimmer?.firstName ?? displayName.split(' ')[0]}
                    lastName={activeSwimmer?.lastName ?? displayName.split(' ')[1]}
                  />
                  <span className="absolute bottom-0 right-0 size-3.5 rounded-full border-2 border-surface-container-low bg-secondary" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-headline-md text-on-surface">{displayName}</h2>
                    {age != null ? (
                      <span className="rounded-full bg-secondary-container px-2 py-0.5 text-label-sm font-semibold text-on-secondary-container">
                        Age {age}
                      </span>
                    ) : null}
                  </div>
                  <p className="truncate text-body-sm text-on-surface-variant">
                    {courseSubtitle}
                    {scheduleLine ? ` • ${scheduleLine}` : ''}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {courseId && deckSwimmers.length > 1 ? (
          <section className="mt-2 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <MaterialIcon name="group" size={18} className="text-primary" />
                <span className="text-label-lg font-bold text-on-surface">
                  {date ? `${words.Many} this day` : `Course ${words.many}`}
                </span>
              </div>
              <span className="text-label-sm text-on-surface-variant">{words.count(deckSwimmers.length)}</span>
            </div>
            <div className="flex gap-3 overflow-x-auto py-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {deckSwimmers.map((swimmer) => {
                const selected = swimmer.childId === childId
                return (
                  <button
                    key={swimmer.childId}
                    type="button"
                    onClick={() => requestSwimmer(swimmer.childId)}
                    className={cn(
                      'flex shrink-0 items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-3.5 transition-all',
                      selected
                        ? 'bg-primary text-on-primary shadow-sm'
                        : 'bg-surface-container-lowest text-on-surface shadow-sm',
                    )}
                  >
                    <div className="relative">
                      <ProfileAvatar firstName={swimmer.firstName} lastName={swimmer.lastName} size="sm" className={selected ? 'ring-2 ring-on-primary/30' : undefined} />
                      {selected ? (
                        <span className="absolute inset-0 flex items-center justify-center bg-primary/25">
                          <MaterialIcon name="check" size={16} className="text-on-primary" />
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-col text-left">
                      <span className="text-label-md font-bold leading-none">
                        {shortName(swimmer.firstName, swimmer.lastName)}
                      </span>
                      <span
                        className={cn(
                          'text-label-sm leading-tight',
                          selected ? 'text-primary-fixed opacity-90' : 'text-on-surface-variant',
                        )}
                      >
                        {courseSubtitle}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          </section>
        ) : null}

        {mine.length ? <SectionCard title={`Not sent for ${displayName}`} className="mt-4"><ProgressQueueList notes={mine} label="Notes not sent" /></SectionCard> : null}
        <section className="mt-4">
          <div className="flat-section flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MaterialIcon name="photo_camera" size={20} className="text-primary" />
                <h3 className="text-headline-sm text-on-surface">Photos</h3>
              </div>
              {photos.length > 0 ? (
                <span className="flex items-center gap-1 rounded-full bg-secondary-container px-2.5 py-1 text-label-sm font-semibold text-on-secondary-container">
                  <MaterialIcon name="check_circle" size={14} />
                  {photos.length} of {MAX_PHOTOS}
                </span>
              ) : null}
            </div>

            {photos.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {photos.map((photo, index) => (
                  <figure key={photo.id} className="overflow-hidden rounded-2xl bg-surface-container">
                    <ProgressPhoto blob={photo.blob} alt={`Photo ${index + 1}`} className="block aspect-square w-full object-cover" />
                    <figcaption>
                      <button type="button" aria-label={`Remove photo ${index + 1}`} disabled={submitting} onClick={() => removePhoto(photo)}
                        className="min-h-11 w-full px-3 text-label-md text-on-surface hover:bg-surface-container-high">Remove</button>
                    </figcaption>
                  </figure>
                ))}
              </div>
            ) : null}
            <p className="text-sm text-on-surface">Leave out sensitive details.</p>
            {photos.length > 0 && <CheckboxField checked={photoConsent} onChange={value => edit(() => setPhotoConsent(value))}>
              I have the rights and permission from each person or their guardian to share these photos with this {words.one}’s family.
            </CheckboxField>}
            {photos.length < MAX_PHOTOS ? <div className="flex flex-wrap gap-2">
              {([['Take photo', 'photo_camera', true], ['Choose photos', 'add_photo_alternate', false]] as const).map(([label, icon, camera]) => (
                <label key={label} className={cn('flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg bg-surface-container px-4 text-label-md font-semibold text-on-surface focus-within:ring-2 focus-within:ring-primary',
                  camera && '[@media(hover:hover)]:hidden', (preparing || submitting || restoring) && 'opacity-50')}>
                  {/* Android can close the app while its camera is open, so the draft is saved first. */}
                  <input type="file" accept="image/*" className="sr-only" disabled={preparing || submitting || restoring} multiple={!camera} capture={camera ? 'environment' : undefined}
                    onClick={() => void flush()} onChange={event => { void addPhotos(Array.from(event.target.files ?? [])); event.target.value = '' }} />
                  <MaterialIcon name={icon} size={20} className="text-primary" />
                  {preparing ? 'Adding…' : label}
                </label>
              ))}
            </div> : <p className="text-sm text-on-surface-variant">{MAX_PHOTOS} photos is the most for one note.</p>}
            {photoError ? <AlertMessage>{photoError}</AlertMessage> : null}

            <div className="flex items-center gap-1.5">
              <MaterialIcon name="lock" size={16} className="text-outline" />
              <p className="text-body-sm text-on-surface-variant">
                Linked parents see your notes and photos. This {words.one}’s other instructors can read notes without photos.
              </p>
            </div>
          </div>
        </section>

        <section className="mt-4">
          <div className="flat-section flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <MaterialIcon name="edit_note" size={20} className="text-primary" />
              <h3 className="text-headline-sm text-on-surface">Progress note</h3>
            </div>
            <div className="rounded-2xl bg-surface-container-low p-3">
              <textarea
                aria-label="Progress note"
                value={note}
                readOnly={restoring || submitting}
                onChange={(event) => { const value = event.target.value; edit(() => setNote(value)) }}
                rows={4}
                maxLength={500}
                placeholder="E.g., Great focus today! Add a note about progress or next steps."
                className="w-full resize-none bg-transparent text-body-md text-on-surface outline-none placeholder:text-outline"
              />
              <div className="flex justify-end pt-2">
                <span className="text-label-sm text-on-surface-variant">{note.length}/500</span>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-label-sm font-bold text-on-surface-variant">
                Quick notes
              </span>
              <div className="flex flex-wrap gap-2">
                {PROGRESS_ALL_QUICK_TAGS.map((tag) => {
                  const active = note.toLowerCase().includes(tag.toLowerCase())
                  return (
                    <button
                      key={tag}
                      type="button"
                      className={cn(
                        'inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 py-1.5 text-label-md transition-all',
                        active
                          ? 'bg-primary text-on-primary shadow-sm'
                          : 'bg-surface-container text-on-surface hover:bg-surface-container-high',
                      )}
                      disabled={restoring || submitting}
                      onClick={() => edit(() => setNote((prev) => appendQuickTagToNote(prev, tag)))}
                    >
                      <MaterialIcon name={active ? 'check' : 'add'} size={16} />
                      {tag}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </section>

        {error ? <AlertMessage className="mt-3">{error}</AlertMessage> : null}
        {saveError && hasDraft ? <AlertMessage className="mt-3">{saveError}</AlertMessage> : null}
        {hasDraft && !submitting ? <div className="mt-3 flex min-h-11 items-center justify-between gap-3">
          <p className="text-sm text-on-surface-variant" role="status">{saved ? 'Draft saved on this device' : ''}</p>
          <Popup title="Discard this draft?" trigger={open => <ActionButton variant="ghost" size="sm" onClick={open}>Discard draft</ActionButton>}>
            {close => <>
              <p className="text-sm text-slate-700">Your note{photos.length ? ' and photos' : ''} for {displayName} will be deleted from this device.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <ActionButton onClick={() => { close(); void discardDraft() }}>Discard draft</ActionButton>
                <ActionButton variant="secondary" onClick={close}>Keep it</ActionButton>
              </div>
            </>}
          </Popup>
        </div> : null}
        {others > 0 ? <ActionButton variant="ghost" size="sm" className="mt-3" onClick={() => confirmNavigation(() => navigate(INSTRUCTOR_PROGRESS_QUEUE_PATH))}>
          {others} {mine.length ? 'other ' : ''}{others === 1 ? 'note' : 'notes'} not sent
        </ActionButton> : null}
        {loadingMeta ? (
          <SkeletonCards layout="studentSummary" count={1} label={`Loading ${words.one}…`} />
        ) : null}
      </div>

      <aside className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 border-t border-outline-variant/20 bg-surface/95 px-margin-screen pb-3 pt-3 backdrop-blur-xl md:left-64 md:bottom-0 md:pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-lg flex-col gap-2">
          <Button
            type="button"
            className="min-h-[52px] w-full rounded-lg text-label-lg font-bold"
            disabled={!canSubmit}
            onClick={() => void handleSubmit()}
          >
            <MaterialIcon name={online ? 'send' : 'schedule_send'} size={22} />
            {submitting ? online ? 'Posting…' : 'Saving…' : online ? 'Post update' : 'Save to send later'}
          </Button>
        </div>
      </aside>

      {toast ? (
        <div
          className="fixed inset-x-4 top-[calc(5rem+env(safe-area-inset-top))] max-h-[calc(100dvh-10rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto z-50 mx-auto max-w-md rounded-2xl bg-surface-container-lowest p-card-padding shadow-lg"
          role="status"
        >
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-full bg-secondary-container text-on-secondary-container">
              <MaterialIcon name="task_alt" size={22} />
            </div>
            <div>
              <h4 className="text-headline-sm text-on-surface">{toast.title}</h4>
              <p className="text-body-sm text-on-surface-variant">{toast.text}</p>
            </div>
          </div>
        </div>
      ) : null}
    </InstructorShell>
  )
}
