import { SkeletonRows } from '../ui/LoadingSkeleton'
import { useEffect, useState } from 'react'
import { Surface } from '@cladd-ui/react'
import { resolveEvent, type Role } from '../../../supabase/functions/_shared/notificationEvents'
import { fetchPendingBookingCount } from '../../lib/api/bookingRequests'
import { destination, filters, type Filter, type Notice } from '../../lib/api/inbox'
import { Button, EmptyState, MaterialIcon } from '../ui'

const previewFilters: Filter[] = ['all', 'unread', 'action']
const pageFilters = Object.keys(filters) as Filter[]
const categories = {
  bookings: ['group_add', 'Bookings', 'bg-secondary-fixed', 'text-sky-800'],
  schedule: ['calendar_today', 'Schedule', 'bg-amber-100', 'text-amber-900'],
  payments: ['receipt_long', 'Payments', 'bg-teal-100', 'text-teal-900'],
  account: ['manage_accounts', 'Account', 'bg-slate-200', 'text-primary'],
  other: ['notifications', 'Update', 'bg-surface-container', 'text-primary'],
}
const fullDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

function age(timestamp: string) {
  const minutes = Math.floor((Date.now() - Date.parse(timestamp)) / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return minutes + 'm ago'
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h ago'
  return shortDate.format(new Date(timestamp))
}

function PendingBookings({ userId, review }: { userId: string; review: () => void }) {
  const [count, setCount] = useState<number | null>()
  const [version, setVersion] = useState(0)
  useEffect(() => {
    let current = true
    async function load() {
      const next = await fetchPendingBookingCount(userId).catch(() => null)
      if (current) setCount(next)
    }
    void load()
    const timer = window.setInterval(() => { if (!document.hidden) void load() }, 30000)
    return () => { current = false; window.clearInterval(timer) }
  }, [userId, version])

  function refresh() {
    setCount(undefined)
    setVersion(v => v + 1)
    window.dispatchEvent(new Event('refresh-bookings'))
    window.dispatchEvent(new Event('inbox-updated'))
  }

  return <div className={`mx-2 flex shrink-0 items-center rounded-xl pl-3 text-xs font-semibold ${count ? 'bg-amber-100 text-amber-900' : 'bg-slate-50 text-on-surface-variant'}`}>
    {count ? <button type="button" onClick={review} className="flex min-h-11 flex-1 items-center gap-2 text-left">
      <MaterialIcon name="event_available" size={17} />
      {count} pending {count === 1 ? 'booking' : 'bookings'}
      <MaterialIcon name="chevron_right" size={16} />
    </button> : <span role="status" className="flex-1">
      {count === undefined ? 'Checking bookings…' : count === null ? 'Booking count unavailable' : 'No pending bookings'}
    </span>}
    <Button variant="icon" size="sm" aria-label="Refresh incoming bookings" disabled={count === undefined} onClick={refresh}>
      <MaterialIcon name="refresh" size={18} />
    </Button>
  </div>
}

interface PanelProps {
  role: Role
  userId: string
  filter: Filter
  select: (next: Filter) => void
  reviewBookings: () => void
  data?: { rows: Notice[]; unread: number; more: boolean }
  busy: boolean
  error: boolean
  writeError: boolean
  retry: () => void
  read: (item?: Notice, follow?: boolean) => void
  compact: boolean
  page: number
  changePage: (page: number) => void
  settings: () => void
  viewAll: () => void
}

export function NotificationPanel({
  compact, page, changePage, settings, role, userId, filter, select, reviewBookings, data, busy, error, writeError, retry, read, viewAll,
}: PanelProps) {
  return (
    <Surface as="section" variant="transparent" outline={false} aria-label={compact ? 'Recent notifications' : 'Notification history'}
      className={compact ? 'absolute right-0 top-[calc(100%+0.75rem)] z-50 w-[min(25rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl bg-white/95 text-primary shadow-xl backdrop-blur-2xl'
        : 'mx-auto my-5 w-full max-w-3xl border border-slate-200 rounded-2xl bg-white/95 text-primary shadow-sm'}
      contentClassName={compact ? 'flex h-auto max-h-[min(40rem,calc(100dvh-6rem-env(safe-area-inset-top)-env(safe-area-inset-bottom)))] flex-col' : 'h-auto sm:p-2'}>
      <div className="shrink-0 px-3 pt-2 sm:px-4">
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-1">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-primary">{compact ? 'Notifications' : 'Inbox'}</h2>
            {data && <span className="rounded-full bg-aqua-mist px-2 py-1 text-xs font-semibold tabular-nums text-sky-800">{data.unread} unread</span>}
          </div>
          <div className="ml-auto flex items-center gap-1">
            <button type="button" disabled={busy || !data?.unread} onClick={() => read()}
              className="flex min-h-11 items-center gap-1 rounded-lg px-1 text-xs font-semibold text-sky-800 hover:bg-aqua-mist disabled:opacity-50">
              <MaterialIcon name="done_all" size={16} /> Mark all read
            </button>
            {!compact && <Button size="sm" variant="icon" aria-label="Notification settings" onClick={settings}>
              <MaterialIcon name="settings" size={19} />
            </Button>}
          </div>
        </div>
        <div role="group" aria-label="Filter notifications" className="-mx-3 flex gap-x-1 overflow-x-auto px-3 pb-2 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
          {(compact ? previewFilters : pageFilters).map(key => <button type="button" key={key} aria-pressed={filter === key}
            onClick={() => select(key)} className="group flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full text-xs font-semibold">
            <span className={`rounded-full px-3 py-1.5 transition-colors ${filter === key ? 'bg-primary text-white' : 'bg-aqua-mist text-primary group-hover:bg-secondary-fixed'}`}>{filters[key]}</span>
          </button>)}
        </div>
      </div>
      {role === 'instructor' && <PendingBookings userId={userId} review={reviewBookings} />}
      <div key={filter} className={compact ? 'min-h-0 overflow-y-auto overscroll-contain p-2' : 'p-2'}>
        {error && <div role="alert" className="flex items-center justify-between pl-2 text-sm">
          Couldn’t refresh notifications. <Button variant="ghost" size="sm" onClick={retry}>Retry</Button>
        </div>}
        {writeError && <p role="alert" className="p-2 text-sm">Couldn’t mark as read. Please try again.</p>}
        {!error && !data && <SkeletonRows label="Loading notifications…" count={3} />}
        {!error && data && !data.rows.length && <EmptyState icon="notifications_none"
          title={page > 1 ? 'No older notifications' : filter === 'unread' ? 'You’re all caught up' : filter === 'action' ? 'No alerts need action' : 'No notifications here yet'}
          description={page > 1 ? 'Select Newer to return to recent updates.' : 'New updates will appear here.'}
          action={page > 1 ? undefined : filter !== 'all'
            ? <Button size="sm" onClick={() => select('all')}>Show all</Button>
            : <Button size="sm" onClick={settings}>Notification settings</Button>} />}
        <ul className="space-y-2">
          {data?.rows.map(item => {
            const spec = resolveEvent(item.type, role)
            const [icon, category, background, color] = categories[spec?.category ?? 'other']
            const unread = !item.is_read
            return <li key={item.id} className={`flex items-start rounded-xl transition-colors hover:bg-secondary-fixed/60 ${unread ? 'bg-aqua-mist-strong' : 'bg-white/80'}`}>
              <button type="button" disabled={busy || (!unread && !destination(item, role))}
                onClick={() => read(item, true)}
                className="flex min-w-0 flex-1 items-start gap-3 rounded-xl p-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
                <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${background} ${color}`}>
                  <MaterialIcon name={item.type === 'cheer' ? 'celebration' : icon} size={18} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1 break-words">
                  <span className="flex flex-wrap items-center gap-x-3 text-xs text-on-surface-variant">
                    {unread && <span className="size-2 rounded-full bg-secondary"><span className="sr-only">Unread</span></span>}
                    <span className={`text-xs font-semibold ${color}`}>{category}</span>
                    <time className="tabular-nums" dateTime={item.created_at} title={fullDate.format(new Date(item.created_at))}>{compact ? age(item.created_at) : fullDate.format(new Date(item.created_at))}</time>
                    {item.ids && <span className="text-xs">{item.ids.length} alerts</span>}
                  </span>
                  <span className={`text-sm font-semibold leading-5 text-primary ${compact ? 'line-clamp-2' : ''}`}>{item.title}</span>
                  <span className={`text-pretty text-on-surface-variant ${compact ? 'line-clamp-2 text-xs leading-[1.125rem]' : 'text-sm leading-5'}`}>{item.body}</span>
                </span>
              </button>
              {unread && <button type="button" disabled={busy} title="Mark as read" className="group mt-1 mr-1 grid size-11 shrink-0 place-items-center rounded-lg"
                aria-label={'Mark as read: ' + item.title} onClick={() => read(item)}>
                <span className="grid size-7 place-items-center rounded-lg bg-white text-on-surface-variant group-hover:text-sky-800"><MaterialIcon name="check" size={16} /></span>
              </button>}
            </li>
          })}
        </ul>
      </div>
      {compact ? <div className="shrink-0 p-2 pt-1">
        <button type="button" onClick={viewAll} className="flex min-h-11 w-full items-center justify-center gap-1 rounded-xl bg-aqua-mist text-xs font-semibold text-sky-800 hover:bg-secondary-fixed">
          View all notifications <MaterialIcon name="arrow_forward" size={16} />
        </button>
      </div> : (page > 1 || data?.more) && <nav aria-label="Notification pages" className="flex items-center justify-between gap-2 p-2">
        <button type="button" disabled={page === 1} onClick={() => changePage(page - 1)}
          className="flex min-h-11 items-center gap-1 rounded-xl bg-aqua-mist px-3 text-xs font-semibold text-sky-800 disabled:opacity-50">
          <MaterialIcon name="arrow_back" size={16} /> Newer
        </button>
        <span className="text-xs tabular-nums text-on-surface-variant">Page {page}</span>
        <button type="button" disabled={!data?.more} onClick={() => changePage(page + 1)}
          className="flex min-h-11 items-center gap-1 rounded-xl bg-aqua-mist px-3 text-xs font-semibold text-sky-800 disabled:opacity-50">
          Older <MaterialIcon name="arrow_forward" size={16} />
        </button>
      </nav>}
    </Surface>
  )
}
