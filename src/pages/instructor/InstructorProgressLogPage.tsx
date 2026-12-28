import { SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { useEffect, useRef, useState } from 'react'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { createProgressLog } from '../../lib/api/progressLogs'
import {
  fetchSessionDeckCourse,
  fetchSessionDeckSwimmers,
  fetchSwimmerDateOfBirth,
  type SessionDeckSwimmer,
} from '../../lib/api/sessionDeck'
import { tidyScheduleDays } from '../../lib/courseSchedule'
import { fetchInstructorSwimmers } from '../../lib/api/instructorSwimmers'
import {
  instructorProgressLogPath,
  instructorProgressLogReturnPath,
  parseInstructorProgressLogSearch,
} from '../../lib/appNavigation'
import { isoWeekdayFromDateKey, isCalendarDateKey } from '../../lib/timeZone/calendar'
import { DiscardChangesPrompt } from '../../components/instructor/DiscardChangesPrompt'
import { useUnsavedWarning } from '../../components/instructor/useUnsavedWarning'
import { formatAppError } from '../../lib/errors'
import { ageFromDateOfBirth } from '../../lib/swimmers'
import { PROGRESS_ALL_QUICK_TAGS, appendQuickTagToNote } from '../../lib/progressLogTags'
import { Button, MaterialIcon, ProfileAvatar } from '../../components/ui'
import { cn } from '../../lib/cn'

function shortName(first: string, last: string) {
  return `${first} ${last.charAt(0)}.`
}

export function InstructorProgressLogPage() {
  const { search, replace, goBack, navigate } = useAppPath()
  const { user } = useAuth()
  const { childId, courseId, date, from } = parseInstructorProgressLogSearch(search)
  const returnPath = instructorProgressLogReturnPath(search)

  const [deckSwimmers, setDeckSwimmers] = useState<SessionDeckSwimmer[]>([])
  const [courseMeta, setCourseMeta] = useState<Awaited<ReturnType<typeof fetchSessionDeckCourse>> | null>(
    null,
  )
  const [fallbackLabel, setFallbackLabel] = useState<string | null>(null)
  const [dateOfBirth, setDateOfBirth] = useState<string | null>(null)
  const [loadingMeta, setLoadingMeta] = useState(true)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const previewUrlsRef = useRef<string[]>([])
  const [note, setNote] = useState('')
  const [photoConsent, setPhotoConsent] = useState(false)
  const [photoFiles, setPhotoFiles] = useState<File[]>([])
  const [previewUrls, setPreviewUrls] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const [pendingLeave, setPendingLeave] = useState<{ childId: string | null } | null>(null)
  const hasDraft = Boolean(note.trim()) || photoFiles.length > 0
  useUnsavedWarning(hasDraft)

  const activeSwimmer = deckSwimmers.find(row => row.childId === childId)

  const displayName = activeSwimmer
    ? `${activeSwimmer.firstName} ${activeSwimmer.lastName}`
    : fallbackLabel ?? 'Student'

  const age = dateOfBirth ? ageFromDateOfBirth(dateOfBirth) : null

  function clearPhoto() {
    previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url))
    previewUrlsRef.current = []
    setPhotoConsent(false)
    setPhotoFiles([])
    setPreviewUrls([])
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  useEffect(() => {
    async function loadMeta() {
      if (!childId) return
      try {
        if (courseId) {
          const [meta, swimmers] = await Promise.all([
            fetchSessionDeckCourse(courseId),
            fetchSessionDeckSwimmers(courseId, date),
          ])
          setCourseMeta(meta)
          const weekday = isCalendarDateKey(date) ? isoWeekdayFromDateKey(date) : null
          setDeckSwimmers(weekday === null || !meta?.slotIntervalMinutes ? swimmers
            : swimmers.filter((row) => row.childId === childId || row.slotAssignments.some((slot) => slot.dayOfWeek === weekday)))
        } else {
          const rows = await fetchInstructorSwimmers()
          const entry = rows.find((row) => row.childId === childId)
          if (entry) {
            setFallbackLabel(`${entry.firstName} ${entry.lastName}`)
          }
        }

        setDateOfBirth(await fetchSwimmerDateOfBirth(childId))
      } catch (err) {
        setError(formatAppError(err))
      } finally {
        setLoadingMeta(false)
      }
    }
    void loadMeta()
  }, [childId, courseId, date])

  useEffect(() => () => previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url)), [])

  function leaveLog() {
    goBack(returnPath)
  }

  function requestLeave() {
    if (hasDraft) setPendingLeave({ childId: null })
    else leaveLog()
  }

  function requestSwimmer(nextChildId: string) {
    if (nextChildId === childId) return
    if (hasDraft) setPendingLeave({ childId: nextChildId })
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

  function handleFileChange(files: File[]) {
    if (files.length > 5) {
      setError('Choose no more than 5 photos for one update.')
      return
    }
    clearPhoto()
    if (files.length === 0) return
    const urls = files.map((file) => URL.createObjectURL(file))
    previewUrlsRef.current = urls
    setPhotoFiles(files)
    setPreviewUrls(urls)
  }

  async function handleSubmit() {
    if (!childId || !canSubmit || toast) return
    setSubmitting(true)
    setError(null)
    try {
      await createProgressLog({
        childId,
        courseId,
        note,
        photoFiles,
      })
      setNote('')
      clearPhoto()
      setPendingLeave(null)
      const currentIndex = deckSwimmers.findIndex((row) => row.childId === childId)
      const nextSwimmer = from === 'deck' && currentIndex >= 0 ? deckSwimmers[currentIndex + 1] : undefined
      setToast(nextSwimmer ? `Next: ${nextSwimmer.firstName}.` : 'Linked parents can see it now.')
      window.setTimeout(() => {
        setToast(null)
        if (nextSwimmer) selectSwimmer(nextSwimmer.childId)
        else leaveLog()
      }, 1200)
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setSubmitting(false)
    }
  }

  const courseSubtitle = courseMeta?.name ?? (courseId ? 'Course session' : '')
  const scheduleLine = tidyScheduleDays(courseMeta?.scheduleDetails) || courseMeta?.location?.trim() || ''

  const canSubmit = Boolean(note.trim() || photoFiles.length > 0) && !submitting && (!photoFiles.length || photoConsent)

  if (!childId) {
    return (
      <InstructorShell
        activeTab={courseId ? 'courses' : 'swimmers'}
        onNavigate={navigate}
        instructorName={user?.fullName ?? 'Instructor'}
        screenTitle="Log student progress"
        onBack={leaveLog}
      >
        <div className="flex min-h-64 flex-col items-center justify-center gap-3 px-margin-screen">
          <p className="text-body-md text-on-surface-variant">Choose a student to log progress.</p>
          <Button type="button" variant="secondary" className="rounded-lg" onClick={leaveLog}>
            Go to students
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
      screenTitle="Log student progress"
      onBack={requestLeave}
    >
      <div className="mx-auto w-full max-w-lg flex-1 px-margin-screen pb-44 pt-4">
        {pendingLeave ? <DiscardChangesPrompt
          title={pendingLeave.childId ? 'Discard this draft and switch?' : 'Discard this draft?'}
          description={`Your note${photoFiles.length ? ' and photos' : ''} for ${displayName} have not been posted.`}
          confirmLabel="Discard draft"
          onKeep={() => setPendingLeave(null)}
          onDiscard={() => pendingLeave.childId ? selectSwimmer(pendingLeave.childId) : leaveLog()}
        /> : null}
        <section className="pb-2 pt-3">
          <div className="flex flex-col gap-3 rounded-2xl bg-surface-container-low p-card-padding shadow-[0_4px_16px_-2px_rgba(8,145,178,0.08)]">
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
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-fixed text-primary">
                <MaterialIcon name="edit_note" size={24} />
              </div>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl bg-surface-container px-3 py-2 text-on-surface">
              <MaterialIcon name="photo_camera" size={20} className="shrink-0 text-primary" />
              <p className="flex-1 text-body-sm">Share a note or photo from the Session</p>
            </div>
          </div>
        </section>

        {courseId && deckSwimmers.length > 1 ? (
          <section className="mt-2 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <MaterialIcon name="group" size={18} className="text-primary" />
                <span className="text-label-lg font-bold uppercase tracking-wider text-on-surface">
                  {date ? 'Students this day' : 'Course students'}
                </span>
              </div>
              <span className="text-label-sm text-on-surface-variant">{deckSwimmers.length} students</span>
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
                      'flex shrink-0 items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-3.5 transition-all active:scale-95',
                      selected
                        ? 'bg-primary text-on-primary shadow-[0_4px_16px_-2px_rgba(8,145,178,0.25)]'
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

        <section className="mt-4">
          <div className="flex flex-col gap-3 rounded-2xl bg-surface-container-lowest p-card-padding shadow-[0_4px_16px_-2px_rgba(8,145,178,0.08)]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MaterialIcon name="photo_camera" size={20} className="text-primary" />
                <h3 className="text-headline-sm text-on-surface">Photos</h3>
              </div>
              {photoFiles.length > 0 ? (
                <span className="flex items-center gap-1 rounded-full bg-secondary-container px-2.5 py-1 text-label-sm font-semibold text-on-secondary-container">
                  <MaterialIcon name="check_circle" size={14} />
                  {photoFiles.length} {photoFiles.length === 1 ? 'photo' : 'photos'} attached
                </span>
              ) : null}
            </div>

            {previewUrls.length > 0 ? (
              <div className="grid grid-cols-2 gap-3">
                {previewUrls.map((url, index) => (
                  <figure key={url} className="overflow-hidden rounded-2xl bg-surface-container">
                    <img src={url} alt={`Photo preview ${index + 1}`} className="aspect-square w-full object-cover" />
                    <figcaption className="truncate px-2 py-1 text-label-sm text-on-surface-variant">{photoFiles[index]?.name}</figcaption>
                  </figure>
                ))}
                <button type="button" className="min-h-11 rounded-lg border border-outline-variant px-3 text-label-md text-on-surface" onClick={clearPhoto}>
                  Remove all photos
                </button>
              </div>
            ) : null}
            <p className="text-sm text-on-surface">Only you and this student’s linked parents can view these photos in the app. Leave out sensitive details.</p>
            {photoFiles.length > 0 && <label className="flex min-h-11 items-center gap-2 text-sm text-on-surface">
              <input type="checkbox" checked={photoConsent} onChange={event => setPhotoConsent(event.target.checked)} />
              I have the rights and permission from each person or their guardian to share these photos with this student’s family.
            </label>}
            <label className="focus-within:ring-2 focus-within:ring-primary flex min-h-24 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-outline-variant/50 bg-surface-container px-3 text-on-surface-variant">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                className="sr-only"
                onChange={(e) => handleFileChange(Array.from(e.target.files ?? []))}
              />
              <MaterialIcon name="add_a_photo" size={28} className="text-primary" />
              <span className="text-label-md font-semibold text-on-surface">
                {photoFiles.length ? 'Replace photos (up to 5)' : 'Tap to add up to 5 photos'}
              </span>
            </label>

            <div className="flex items-center gap-1.5">
              <MaterialIcon name="lock" size={16} className="text-outline" />
              <p className="text-body-sm text-on-surface-variant">
                Photos and notes are visible to you and this student’s linked parents
              </p>
            </div>
          </div>
        </section>

        <section className="mt-4">
          <div className="flex flex-col gap-3 rounded-2xl bg-surface-container-lowest p-card-padding shadow-[0_4px_16px_-2px_rgba(8,145,178,0.08)]">
            <div className="flex items-center gap-2">
              <MaterialIcon name="edit_note" size={20} className="text-primary" />
              <h3 className="text-headline-sm text-on-surface">Progress note</h3>
            </div>
            <div className="rounded-2xl bg-surface-container-low p-3">
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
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
              <span className="text-label-sm font-bold uppercase tracking-wider text-on-surface-variant">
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
                        'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-label-md transition-all active:scale-95',
                        active
                          ? 'bg-primary text-on-primary shadow-sm'
                          : 'bg-surface-container text-on-surface hover:bg-surface-container-high',
                      )}
                      onClick={() => setNote((prev) => appendQuickTagToNote(prev, tag))}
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

        {error ? <p className="mt-3 text-body-sm text-error">{error}</p> : null}
        {loadingMeta ? (
          <SkeletonCards layout="studentSummary" count={1} label="Loading student…" />
        ) : null}
      </div>

      <aside className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 border-t border-outline-variant/20 bg-surface/95 px-margin-screen pb-3 pt-3 backdrop-blur-xl md:left-64 md:bottom-0 md:pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-lg flex-col gap-2">
          <Button
            type="button"
            className="min-h-[52px] w-full rounded-lg text-label-lg font-bold shadow-[0_8px_20px_-4px_rgba(8,145,178,0.35)]"
            disabled={!canSubmit}
            onClick={() => void handleSubmit()}
          >
            <MaterialIcon name="send" size={22} />
            {submitting ? 'Posting…' : 'Post update'}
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
              <h4 className="text-headline-sm text-on-surface">Update posted</h4>
              <p className="text-body-sm text-on-surface-variant">{toast}</p>
            </div>
          </div>
        </div>
      ) : null}
    </InstructorShell>
  )
}
