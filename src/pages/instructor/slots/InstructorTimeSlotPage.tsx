import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { wavePhaseFor } from '../../../components/graphics/DriftWaves'
import { ClassContextBanner } from '../../../components/home/ClassContextBanner'
import { InstructorShell } from '../../../components/navigation/InstructorShell'
import {
  AlertMessage,
  EmptyState,
  MaterialIcon,
  PageTopBar,
  ProfileAvatar,
  SectionCard,
  StatusBadge,
} from '../../../components/ui'
import { useAppPath } from '../../../hooks/useAppPath'
import { useAuth } from '../../../hooks/useAuth'
import { assignClassSlot, assignmentForWeekday, type ClassSlotSwimmer } from '../../../lib/api/classSlots'
import {
  instructorClassDetailPath,
  instructorSwimmerPath,
  instructorTimeSlotPath,
} from '../../../lib/appNavigation'
import { accentForClass } from '../../../lib/classAccent'
import {
  formatTime12h,
  formatTimeRange12h,
  normalizeClock,
  weekdayListLabel,
  weekdayLong,
  weekdayShort,
} from '../../../lib/classSchedule'
import { cn } from '../../../lib/cn'
import { formatAppError } from '../../../lib/errors'
import { formatClassCodeDisplay, inviteLinkForSlot } from '../../../lib/instructorInvite'
import { slotDayCells, useClassSlotData } from './useClassSlotData'

interface InstructorTimeSlotPageProps {
  classId: string
  slotStart: string
  onNavigate: (path: string) => void
}

function fullName(swimmer: ClassSlotSwimmer): string {
  return `${swimmer.firstName} ${swimmer.lastName}`.trim()
}

export function InstructorTimeSlotPage({ classId, slotStart, onNavigate }: InstructorTimeSlotPageProps) {
  const { user } = useAuth()
  const { goBack, replace } = useAppPath()
  const { board, classRow, loading, error, setError, reload } = useClassSlotData(classId)
  const [pickerDay, setPickerDay] = useState<number | null>(null)
  const [query, setQuery] = useState('')
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null)
  const [savingDay, setSavingDay] = useState<number | 'all' | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  const start = normalizeClock(slotStart) ?? slotStart
  const slotIndex = board ? board.slots.findIndex((row) => row.start === start) : -1
  const slot = board && slotIndex >= 0 ? board.slots[slotIndex] : null
  const previous = board && slotIndex > 0 ? board.slots[slotIndex - 1] : null
  const next = board && slotIndex >= 0 && slotIndex < board.slots.length - 1 ? board.slots[slotIndex + 1] : null
  const cells = board && slot ? slotDayCells(board, slot) : []
  const openDays = cells.filter((cell) => !cell.swimmer).map((cell) => cell.day)

  const holderId = pickerDay === null ? null : cells.find((cell) => cell.day === pickerDay)?.swimmer?.childId
  const needle = query.trim().toLowerCase()
  const candidates =
    board && pickerDay !== null
      ? board.swimmers.filter(
          (swimmer) =>
            swimmer.childId !== holderId &&
            swimmer.enrollmentStatus !== 'inactive' &&
            (!needle || fullName(swimmer).toLowerCase().includes(needle)),
        )
      : []

  function openPicker(day: number) {
    setPickerDay((current) => (current === day ? null : day))
    setQuery('')
    setSelectedChildId(null)
  }

  async function assign(days: number[]) {
    if (!selectedChildId || !slot || days.length === 0) return
    const swimmer = board?.swimmers.find((row) => row.childId === selectedChildId)
    setSavingDay(days.length > 1 ? 'all' : days[0])
    setError(null)
    try {
      for (const day of days) {
        await assignClassSlot(classId, selectedChildId, day, slot.start)
      }
      await reload()
      setPickerDay(null)
      setSelectedChildId(null)
      setToast(`${swimmer?.firstName ?? 'Swimmer'} placed on ${weekdayListLabel(days)}.`)
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setSavingDay(null)
    }
  }

  async function removeFromDay(swimmer: ClassSlotSwimmer, day: number) {
    setSavingDay(day)
    setError(null)
    try {
      await assignClassSlot(classId, swimmer.childId, day, null)
      await reload()
      setToast(`${swimmer.firstName} removed from ${weekdayShort(day)}.`)
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setSavingDay(null)
    }
  }

  async function copy(text: string, message: string) {
    try {
      await navigator.clipboard.writeText(text)
      setToast(message)
    } catch {
      setToast('Could not copy. Select the text and copy it manually.')
    }
  }

  const slotLink = classRow && slot ? inviteLinkForSlot(classRow.class_code, slot.start) : ''
  const slotsPath = instructorClassDetailPath(classId, { tab: 'schedule', from: 'classes' })

  return (
    <InstructorShell activeTab="classes" onNavigate={onNavigate} instructorName={user?.fullName ?? 'Coach'} wideContent>
      <div className="flex flex-col px-margin-screen">
        <PageTopBar
          backLabel="Time slots"
          onBack={() => goBack(slotsPath)}
          action={
            slot ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!previous}
                  onClick={() => previous && replace(instructorTimeSlotPath(classId, previous.start))}
                  aria-label={previous ? `Earlier slot, ${formatTime12h(previous.start)}` : 'No earlier slot'}
                  className="inline-flex h-10 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-semibold text-cyan-800 shadow-sm hover:bg-slate-50 disabled:opacity-40"
                >
                  <MaterialIcon name="chevron_left" size={20} />
                  <span className="hidden sm:inline">Earlier</span>
                </button>
                <button
                  type="button"
                  disabled={!next}
                  onClick={() => next && replace(instructorTimeSlotPath(classId, next.start))}
                  aria-label={next ? `Later slot, ${formatTime12h(next.start)}` : 'No later slot'}
                  className="inline-flex h-10 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-semibold text-cyan-800 shadow-sm hover:bg-slate-50 disabled:opacity-40"
                >
                  <span className="hidden sm:inline">Later</span>
                  <MaterialIcon name="chevron_right" size={20} />
                </button>
              </div>
            ) : undefined
          }
        />

        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">Loading time slot…</p>
        ) : !board || !classRow ? (
          error ? (
            <AlertMessage>{error}</AlertMessage>
          ) : (
            <EmptyState title="Class not found" description="It may have been deleted, or it belongs to another coach." />
          )
        ) : !slot ? (
          <EmptyState
            title="This time slot no longer exists"
            description="The class schedule or lesson length may have changed."
            action={
              <button
                type="button"
                onClick={() => replace(slotsPath)}
                className="inline-flex h-10 items-center rounded-lg bg-cyan-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-800"
              >
                See all time slots
              </button>
            }
          />
        ) : (
          <div className="flex flex-col gap-4 pb-10">
            <ClassContextBanner
              accent={accentForClass(classId)}
              title={formatTimeRange12h(slot.start, slot.end)}
              pill="Time slot"
              subtitle={`${board.className} · ${weekdayListLabel(board.daysOfWeek)}`}
              wavePhase={wavePhaseFor(classId)}
              aside={
                <div className="rounded-lg border border-white/25 bg-white/15 px-3 py-2 text-center backdrop-blur-sm">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-white/90">Days filled</span>
                  <span className="text-headline-sm font-extrabold text-white">
                    {cells.length - openDays.length} / {cells.length}
                  </span>
                </div>
              }
            />

            {error ? <AlertMessage>{error}</AlertMessage> : null}

            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
              <SectionCard
                title="Swimmers by day"
                icon="groups"
                description="One swimmer per day. Placing a swimmer moves them from any other time that day."
              >
                {board.swimmers.length === 0 ? (
                  <EmptyState
                    title="No swimmers in this class yet"
                    description="Share this time slot's QR code, or add swimmers from the roster."
                    action={
                      <button
                        type="button"
                        onClick={() => onNavigate(instructorClassDetailPath(classId, { tab: 'roster', from: 'classes' }))}
                        className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-cyan-800 hover:bg-slate-50"
                      >
                        <MaterialIcon name="group_add" size={18} />
                        Roster & invite
                      </button>
                    }
                  />
                ) : (
                  <ul className="flex flex-col gap-2">
                    {cells.map(({ day, swimmer }) => {
                      const pickerOpen = pickerDay === day
                      return (
                        <li key={day} className="rounded-xl bg-slate-50 px-4 py-3">
                          <div className="flex items-center gap-3">
                            <span className="w-24 shrink-0 text-sm font-semibold text-slate-900">{weekdayLong(day)}</span>
                            {swimmer ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onNavigate(
                                      instructorSwimmerPath(swimmer.childId, {
                                        from: instructorTimeSlotPath(classId, slot.start),
                                      }),
                                    )
                                  }
                                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                >
                                  <ProfileAvatar firstName={swimmer.firstName} lastName={swimmer.lastName} size="xs" />
                                  <span className="truncate font-semibold text-slate-900 hover:text-cyan-800">
                                    {fullName(swimmer)}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openPicker(day)}
                                  className="h-8 shrink-0 rounded-lg px-2.5 text-sm font-semibold text-cyan-800 hover:bg-white"
                                >
                                  Change
                                </button>
                                <button
                                  type="button"
                                  disabled={savingDay === day}
                                  onClick={() => void removeFromDay(swimmer, day)}
                                  aria-label={`Remove ${fullName(swimmer)} from ${weekdayLong(day)}`}
                                  className="h-8 shrink-0 rounded-lg px-2.5 text-sm font-semibold text-slate-500 hover:bg-white hover:text-red-700 disabled:opacity-50"
                                >
                                  {savingDay === day ? 'Removing…' : 'Remove'}
                                </button>
                              </>
                            ) : (
                              <>
                                <span className="flex-1">
                                  <StatusBadge tone="attention">Open</StatusBadge>
                                </span>
                                <button
                                  type="button"
                                  aria-expanded={pickerOpen}
                                  onClick={() => openPicker(day)}
                                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-cyan-800 hover:bg-slate-50"
                                >
                                  <MaterialIcon name="person_add" size={16} />
                                  Assign
                                </button>
                              </>
                            )}
                          </div>

                          {pickerOpen ? (
                            <div className="mt-3 flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3">
                              <label>
                                <span className="sr-only">Search swimmers</span>
                                <span className="relative block">
                                  <MaterialIcon
                                    name="search"
                                    size={18}
                                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                                  />
                                  <input
                                    type="search"
                                    autoFocus
                                    value={query}
                                    onChange={(event) => setQuery(event.target.value)}
                                    placeholder="Search swimmers in this class"
                                    className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-cyan-700 focus:ring-2 focus:ring-cyan-700/20"
                                  />
                                </span>
                              </label>
                              {candidates.length === 0 ? (
                                <p className="px-1 text-sm text-slate-500">No swimmers match.</p>
                              ) : (
                                <ul role="listbox" aria-label="Swimmers" className="flex max-h-56 flex-col gap-1 overflow-y-auto">
                                  {candidates.map((candidate) => {
                                    const current = assignmentForWeekday(candidate.assignments, day)
                                    const selected = selectedChildId === candidate.childId
                                    return (
                                      <li key={candidate.childId} role="option" aria-selected={selected}>
                                        <button
                                          type="button"
                                          onClick={() => setSelectedChildId(selected ? null : candidate.childId)}
                                          className={cn(
                                            'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left',
                                            selected ? 'bg-emerald-50 ring-2 ring-cyan-700' : 'hover:bg-slate-50',
                                          )}
                                        >
                                          <ProfileAvatar firstName={candidate.firstName} lastName={candidate.lastName} size="xs" />
                                          <span className="min-w-0 flex-1">
                                            <span className="block truncate text-sm font-semibold text-slate-900">
                                              {fullName(candidate)}
                                            </span>
                                            <span className="block truncate text-xs text-slate-500">
                                              {current
                                                ? `Now at ${formatTime12h(current.slotStartTime)} on ${weekdayShort(day)} — moves here`
                                                : `Free on ${weekdayShort(day)}`}
                                            </span>
                                          </span>
                                          {selected ? (
                                            <MaterialIcon name="check_circle" size={18} className="text-cyan-700" filled />
                                          ) : null}
                                        </button>
                                      </li>
                                    )
                                  })}
                                </ul>
                              )}
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  disabled={!selectedChildId || savingDay !== null}
                                  onClick={() => void assign([day])}
                                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-cyan-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-800 disabled:opacity-50"
                                >
                                  {savingDay === day ? 'Placing…' : `Place on ${weekdayShort(day)}`}
                                </button>
                                {openDays.filter((openDay) => openDay !== day).length > 0 ? (
                                  <button
                                    type="button"
                                    disabled={!selectedChildId || savingDay !== null}
                                    onClick={() => void assign([...new Set([day, ...openDays])].sort((a, b) => a - b))}
                                    className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-cyan-800 hover:bg-slate-50 disabled:opacity-50"
                                  >
                                    {savingDay === 'all'
                                      ? 'Placing…'
                                      : `Place on all open days (${new Set([day, ...openDays]).size})`}
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => setPickerDay(null)}
                                  className="h-10 rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : null}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </SectionCard>

              <SectionCard
                title="Invite for this time slot"
                icon="qr_code_2"
                description="Parents who scan or open this link join the class and take this time on every open day."
              >
                <div className="flex flex-col items-center gap-4">
                  {openDays.length === 0 ? (
                    <p className="w-full rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                      Every day is filled. Parents who use this link will be told the slot is full and can join the
                      class without a lesson time.
                    </p>
                  ) : (
                    <p className="w-full text-sm text-slate-600">
                      Open on <span className="font-semibold text-slate-900">{weekdayListLabel(openDays)}</span>.
                    </p>
                  )}

                  <div className="rounded-xl border border-slate-100 bg-white p-4 shadow-sm">
                    <QRCodeSVG value={slotLink} size={184} level="M" marginSize={0} aria-label="Time slot invite QR code" />
                  </div>

                  <div className="w-full">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Time slot link</p>
                    <div className="mt-1 flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3">
                      <span className="min-w-0 flex-1 truncate text-sm text-slate-700" title={slotLink}>
                        {slotLink}
                      </span>
                      <button
                        type="button"
                        onClick={() => void copy(slotLink, 'Time slot link copied.')}
                        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-cyan-700 px-3 text-sm font-semibold text-white hover:bg-cyan-800"
                      >
                        <MaterialIcon name="link" size={16} />
                        Copy link
                      </button>
                    </div>
                  </div>

                  <div className="w-full">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Class join code</p>
                    <div className="mt-1 flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3">
                      <span className="font-mono text-xl font-bold tracking-[0.2em] text-slate-900">
                        {formatClassCodeDisplay(classRow.class_code)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void copy(classRow.class_code, 'Join code copied.')}
                        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-cyan-800 hover:bg-slate-50"
                      >
                        <MaterialIcon name="content_copy" size={16} />
                        Copy code
                      </button>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      The code alone joins the class without a lesson time; you place the swimmer here afterwards.
                    </p>
                  </div>
                </div>
              </SectionCard>
            </div>
          </div>
        )}
      </div>

      {toast ? (
        <div
          role="status"
          className="pointer-events-none fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-lg md:bottom-8"
        >
          {toast}
        </div>
      ) : null}
    </InstructorShell>
  )
}
