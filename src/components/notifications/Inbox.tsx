import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { destination, fetchInbox, markRead, type Filter, type Notice } from '../../lib/api/inbox'
import { INSTRUCTOR_HOME_PATH, notificationsPath, NOTIFICATION_SETTINGS_PATH } from '../../lib/appNavigation'
import { NotificationPanel } from './NotificationPanel'
import { MaterialIcon } from '../ui'

type Navigate = (path: string) => void
const action = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-2 text-sm font-semibold text-primary hover:bg-surface-container disabled:opacity-50'
export function NotificationBell({ navigate, closeProfile }: { navigate: Navigate; closeProfile: () => void }) {
  const { user } = useAuth()
  return user ? <Inbox key={user.id} userId={user.id} navigate={navigate} closeProfile={closeProfile} /> : null
}

export function Inbox({ userId, navigate, closeProfile, filter = 'all', page = 1 }: {
  userId: string; navigate: Navigate; closeProfile?: () => void; filter?: Filter; page?: number
}) {
  const { isInstructor } = useAuth()
  const role = isInstructor ? 'instructor' : 'parent'
  const compact = Boolean(closeProfile)
  const [preview, setPreview] = useState<Filter>('all')
  const activeFilter = compact ? preview : filter
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchInbox>>>()
  const [error, setError] = useState(false)
  const [writeError, setWriteError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [revision, refresh] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const bell = useRef<HTMLButtonElement>(null)
  const limit = compact ? (open ? 5 : 0) : 25
  useEffect(() => {
    let sequence = 0
    async function load() {
      const current = ++sequence
      try {
        const next = await fetchInbox(userId, role, activeFilter, (page - 1) * limit, limit)
        if (current === sequence) { setData(next); setError(false) }
      } catch {
        if (current === sequence) setError(true)
      }
    }
    const visible = () => { if (!document.hidden) void load() }
    void load()
    const timer = window.setInterval(visible, 30000)
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('inbox-updated', load)
    return () => {
      sequence++
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('inbox-updated', load)
    }
  }, [userId, role, activeFilter, page, limit, revision])

  useEffect(() => {
    if (!open) return
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') { setOpen(false); bell.current?.focus() }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  function go(path: string) { setOpen(false); navigate(path) }
  async function read(item?: Notice, follow = false) {
    if (busy) return
    setWriteError(false)
    setBusy(true)
    try {
      if (!item?.is_read) await markRead(userId, item?.ids ?? item?.id)
      const route = item && follow && destination(item, role)
      if (route) go(route)
      else if (!item && filter === 'unread' && page > 1) go(notificationsPath(filter))
    } catch { setWriteError(true) }
    finally { setBusy(false) }
  }

  function reviewBookings() {
    setOpen(false)
    const section = document.getElementById('incoming-bookings')
    window.dispatchEvent(new Event('refresh-bookings'))
    if (section) section.scrollIntoView({ block: 'start' })
    else {
      navigate(INSTRUCTOR_HOME_PATH)
      window.scrollTo(0, 0)
    }
  }

  function select(next: Filter) {
    if (!compact) return go(notificationsPath(next))
    if (next === preview) return
    setData(undefined)
    setPreview(next)
  }

  const panel = <NotificationPanel compact={compact} role={role} userId={userId}
    filter={activeFilter} select={select} reviewBookings={reviewBookings}
    page={page} changePage={next => { go(notificationsPath(filter, next)); window.scrollTo(0, 0) }}
    settings={() => go(NOTIFICATION_SETTINGS_PATH)} viewAll={() => go(notificationsPath())}
    data={data} busy={busy} error={error} writeError={writeError}
    retry={() => refresh(v => v + 1)} read={read} />

  if (!compact) return <div className={isInstructor ? 'w-full px-margin-screen pb-4' : 'w-full pb-4'}>{panel}</div>
  return <div ref={root}>
    <button ref={bell} type="button" aria-expanded={open}
      className={action + ' relative !rounded-full focus-visible:outline-2 focus-visible:outline-primary aria-expanded:bg-surface-container'}
      aria-label={data ? `Notifications, ${data.unread} unread` : 'Notifications'}
      onClick={() => {
        closeProfile?.()
        if (!open) { setPreview('all'); setData(undefined); setWriteError(false) }
        setOpen(!open)
      }}>
      <MaterialIcon name="notifications" size={23} filled={open} />
      {!!data?.unread && <span className="absolute right-0 top-0 min-w-5 rounded-full bg-primary px-1 text-center text-xs font-bold leading-5 text-on-primary ring-2 ring-surface">{data.unread > 99 ? '99+' : data.unread}</span>}
    </button>
    {open && panel}
  </div>
}
