import { useEffect, useState } from 'react'
import type { ParentClearanceStatus } from '../../lib/budsFitness'
import { MaterialIcon, ProfileAvatar } from '../ui'
import { cn } from '../../lib/cn'

export interface TodayChild {
  id: string
  firstName: string
  lastName: string
  age: number | null
  avatarUrl?: string | null
}

export interface TodaySession {
  courseId: string
  courseName: string
  location: string | null
  instructorName: string | null
  startLabel: string
  endLabel: string | null
  startsAt: string
}

export interface TodayBudsState {
  status: ParentClearanceStatus
  clearanceTimeLabel: string | null
  reasons: string[]
}

interface TodayChildCardProps {
  child: TodayChild
  todaySession: TodaySession
  budsSubmission: TodayBudsState | null
  onCompleteForm: () => void
  onOpenChild?: () => void
  onOpenCourse?: () => void
}

const zones: Record<
  ParentClearanceStatus,
  { capsule: string; dot: string; text: string; marker: string; markerIcon: string; title: string; shadow: string }
> = {
  MISSING: {
    capsule: 'bg-amber-50',
    dot: 'bg-amber-500 animate-pulse',
    text: 'text-amber-900',
    marker: 'bg-amber-400 text-amber-950',
    markerIcon: 'priority_high',
    title: 'Daily BUDS form required',
    shadow: 'shadow-[0_6px_22px_-2px_rgba(217,119,6,0.16),0_2px_6px_-1px_rgba(15,23,42,0.04)]',
  },
  CLEARED: {
    capsule: 'bg-emerald-50',
    dot: 'bg-emerald-700',
    text: 'text-emerald-800',
    marker: 'bg-emerald-700 text-white',
    markerIcon: 'check',
    title: 'Ready for session',
    shadow: 'shadow-[0_4px_18px_-2px_rgba(11,37,69,0.08),0_2px_6px_-1px_rgba(15,23,42,0.04)]',
  },
  NOT_FIT: {
    capsule: 'bg-surface-container-lowest/80',
    dot: 'bg-rose-600',
    text: 'text-on-tertiary-fixed-variant',
    marker: 'bg-tertiary text-on-tertiary-container',
    markerIcon: 'close',
    title: 'Do not attend today',
    shadow: 'shadow-[0_6px_22px_-2px_rgba(185,5,56,0.12),0_2px_6px_-1px_rgba(15,23,42,0.04)]',
  },
  HOLD_DIET: {
    capsule: 'bg-yellow-50',
    dot: 'bg-yellow-500',
    text: 'text-yellow-900',
    marker: 'bg-yellow-300 text-yellow-950',
    markerIcon: 'restaurant',
    title: 'Meal hold',
    shadow: 'shadow-[0_4px_18px_-2px_rgba(11,37,69,0.08),0_2px_6px_-1px_rgba(15,23,42,0.04)]',
  },
  FLAGGED_CAUTION: {
    capsule: 'bg-orange-50',
    dot: 'bg-orange-500',
    text: 'text-orange-900',
    marker: 'bg-orange-300 text-orange-950',
    markerIcon: 'bedtime',
    title: 'Low sleep: use caution',
    shadow: 'shadow-[0_4px_18px_-2px_rgba(11,37,69,0.08),0_2px_6px_-1px_rgba(15,23,42,0.04)]',
  },
}

const neutralShadow = 'shadow-[0_4px_18px_-2px_rgba(11,37,69,0.08),0_2px_6px_-1px_rgba(15,23,42,0.04)]'

function countdownLabel(startsAt: string, now: number): string | null {
  const delta = new Date(startsAt).getTime() - now
  if (!Number.isFinite(delta)) return null
  if (delta <= 0) return 'In session'
  const totalMinutes = Math.max(1, Math.round(delta / 60000))
  if (totalMinutes < 60) return `in ${totalMinutes}m`
  return `in ${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`
}

function statusDetail(buds: TodayBudsState, name: string): string | null {
  if (buds.status === 'CLEARED') return null
  if (buds.status === 'NOT_FIT') return buds.reasons[0] ?? null
  if (buds.status === 'HOLD_DIET') {
    return buds.clearanceTimeLabel
      ? `Ready at ${buds.clearanceTimeLabel}.`
      : 'Waiting out the two-hour meal window.'
  }
  if (buds.status === 'FLAGGED_CAUTION') {
    return buds.reasons[0] ?? `${name} slept under 6 hours. The session can still happen.`
  }
  return null
}

export function TodayChildCard({
  child,
  todaySession,
  budsSubmission,
  onCompleteForm,
  onOpenChild,
  onOpenCourse,
}: TodayChildCardProps) {
  const [now, setNow] = useState(() => Date.now())
  const name = child.firstName.trim() || 'Your student'
  const fullName = `${child.firstName} ${child.lastName}`.trim()
  const zone = budsSubmission ? zones[budsSubmission.status] : null
  const cannotAttend = budsSubmission?.status === 'NOT_FIT'
  const countdown = cannotAttend ? null : countdownLabel(todaySession.startsAt, now)
  const timeRange = todaySession.endLabel ? `${todaySession.startLabel} – ${todaySession.endLabel}` : todaySession.startLabel
  const detailLine = [todaySession.location?.trim(), todaySession.instructorName?.trim() && `Instructor ${todaySession.instructorName.trim()}`]
    .filter(Boolean)
    .join(' · ')
  const detail = budsSubmission ? statusDetail(budsSubmission, name) : null
  const SessionContainer = onOpenCourse ? 'button' : 'div'

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  if (budsSubmission?.status === 'MISSING') {
    return (
      <article
        role={onOpenChild ? 'group' : undefined}
        tabIndex={onOpenChild ? 0 : undefined}
        aria-label={`${fullName} daily form required`}
        onClick={onOpenChild}
        onKeyDown={(event) => {
          if (!onOpenChild || event.target !== event.currentTarget) return
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onOpenChild()
          }
        }}
        className="today-session-card flex cursor-pointer flex-col gap-1 rounded-2xl border-0 bg-amber-50 p-card-padding shadow-[0_4px_16px_-2px_rgba(217,119,6,0.14)]"
      >
        <p className="text-label-sm font-bold uppercase text-amber-800">BUDS form required</p>
        <p className="text-headline-sm text-amber-950">
          {name} · {todaySession.startLabel}
        </p>
        <p className="text-body-sm text-amber-900">Sign before check-in.</p>
        <button
          type="button"
          className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-amber-500 px-4 py-2 text-label-lg text-on-surface shadow-sm hover:bg-amber-400 active:bg-amber-600"
          onClick={(event) => {
            event.stopPropagation()
            onCompleteForm()
          }}
        >
          <MaterialIcon name="draw" size={18} className="shrink-0" />
          Sign today’s form
        </button>
      </article>
    )
  }

  return (
    <article
      role={onOpenChild ? 'group' : undefined}
      tabIndex={onOpenChild ? 0 : undefined}
      aria-label={onOpenChild ? `View ${fullName}’s student profile` : undefined}
      onClick={onOpenChild}
      onKeyDown={(event) => {
        if (!onOpenChild || event.target !== event.currentTarget) return
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onOpenChild()
        }
      }}
      className={cn(
        'today-session-card flex cursor-pointer flex-col gap-3 rounded-3xl border-0 bg-surface-container-lowest p-card-padding',
        cannotAttend && 'bg-gradient-to-br from-error-container via-surface-container-low to-surface-container-lowest',
        zone?.shadow ?? neutralShadow,
      )}
    >
      <div className="flex items-start gap-3.5">
        <span className="relative shrink-0 rounded-full">
          <ProfileAvatar firstName={child.firstName} lastName={child.lastName} avatarUrl={child.avatarUrl} size="xl" />
          {zone ? (
            <span
              className={cn(
                'absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full shadow-md',
                zone.marker,
              )}
            >
              <MaterialIcon name={zone.markerIcon} size={14} filled />
            </span>
          ) : null}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-1">
            <h3 className="truncate text-headline-md text-on-surface">{fullName}</h3>
            {child.age != null ? (
              <span className="shrink-0 text-label-sm text-on-surface-variant">Age {child.age}</span>
            ) : null}
          </div>
          <SessionContainer
            type={onOpenCourse ? 'button' : undefined}
            onClick={(event) => {
              event.stopPropagation()
              onOpenCourse?.()
            }}
            aria-label={onOpenCourse ? `View ${todaySession.courseName} course and session at ${timeRange}` : undefined}
            className={cn(
              'interactive-card today-session-preview border-0 mt-2.5 flex w-full items-center gap-2 rounded-2xl bg-surface-container-low p-2 text-left',
              onOpenCourse && 'hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            )}
          >
            <div className="min-w-0 flex-1">
              <p className="flex min-w-0 items-center gap-1 text-label-sm font-bold text-primary">
                <MaterialIcon name="event" size={14} className="shrink-0" />
                <span className="truncate">{todaySession.courseName}</span>
              </p>
              <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-label-lg text-on-surface">
                <MaterialIcon name="schedule" size={18} className="shrink-0 text-primary" />
                <span className="truncate">{timeRange}</span>
              </p>
              {detailLine ? <p className="truncate pl-6 text-body-sm text-on-surface-variant">{detailLine}</p> : null}
            </div>
            {countdown ? (
              <span className="shrink-0 rounded-full bg-primary-fixed px-2 py-0.5 text-label-sm text-on-primary-fixed-variant">
                {countdown}
              </span>
            ) : null}
          </SessionContainer>
        </div>
      </div>

      {budsSubmission && zone ? (
        <div className={cn('flex items-start gap-2 rounded-2xl px-3 py-2', zone.capsule)}>
          {cannotAttend ? (
            <MaterialIcon name="warning" size={18} filled aria-hidden="true" className="shrink-0 text-on-tertiary-fixed-variant" />
          ) : (
            <span aria-hidden="true" className={cn('mt-1 size-2.5 shrink-0 rounded-full', zone.dot)} />
          )}
          <div className="min-w-0">
            <p className={cn(cannotAttend ? 'text-label-lg' : 'text-label-md font-bold', zone.text)}>{zone.title}</p>
            {detail ? <p className={cn('mt-1 text-body-sm', cannotAttend ? zone.text : 'text-on-surface-variant')}>{detail}</p> : null}
            {cannotAttend ? (
              <p className="mt-1 text-body-sm text-on-tertiary-fixed-variant">After recovery, ask your instructor about a makeup session.</p>
            ) : null}
          </div>
        </div>
      ) : null}
    </article>
  )
}
