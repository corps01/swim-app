import { INSTRUCTOR_HOME_PATH, INSTRUCTOR_SCHEDULE_CHANGE_PATH, matchInstructorDeckPath } from '../lib/appNavigation'
import { setPageMotion } from '../lib/motion'
import { useCallback, useSyncExternalStore } from 'react'

function subscribe(callback: () => void) {
  window.addEventListener('popstate', callback)
  return () => window.removeEventListener('popstate', callback)
}

function getPathname() {
  return window.location.pathname
}

function getSearch() {
  return window.location.search
}

function currentPath() {
  return `${window.location.pathname}${window.location.search}`
}

/** Depth counts only entries pushed by this app, not unrelated browser history. */
function appHistoryDepth(): number {
  const state: unknown = window.history.state
  if (!state || typeof state !== 'object' || !('splashpass' in state) || state.splashpass !== true) return 0
  const depth = 'depth' in state ? state.depth : null
  return typeof depth === 'number' && Number.isSafeInteger(depth) && depth >= 0 ? depth : 0
}

let lastDepth = appHistoryDepth()
let lastPathname = window.location.pathname

// Registered before any component subscribes, so the direction is known when the next screen renders.
window.addEventListener('popstate', () => {
  const depth = appHistoryDepth()
  if (window.location.pathname !== lastPathname) setPageMotion(depth - lastDepth, window.location.pathname)
  lastDepth = depth
  lastPathname = window.location.pathname
})

function commitHistory(path: string, mode: 'push' | 'replace') {
  if (path === currentPath()) return
  const state = { splashpass: true, depth: appHistoryDepth() + (mode === 'push' ? 1 : 0) }
  if (mode === 'push') {
    window.history.pushState(state, '', path)
  } else {
    window.history.replaceState(state, '', path)
  }
  window.dispatchEvent(new PopStateEvent('popstate'))
}

function getRouteSearch() {
  // These two screens read their own query, so changing a filter or a choice must not remount them.
  if (getPathname() === INSTRUCTOR_SCHEDULE_CHANGE_PATH) return ''
  if (matchInstructorDeckPath(getPathname())) {
    const query = new URLSearchParams(getSearch())
    query.delete('show')
    return query.size ? `?${query}` : ''
  }
  if (getPathname() !== INSTRUCTOR_HOME_PATH) return getSearch()
  const query = new URLSearchParams(getSearch())
  for (const key of ['date', 'view', 'course', 'location', 'available']) query.delete(key)
  return query.size ? `?${query}` : ''
}

export function useAppPath({ includeCalendarSearch = true } = {}) {
  const pathname = useSyncExternalStore(subscribe, getPathname, getPathname)
  const searchSnapshot = includeCalendarSearch ? getSearch : getRouteSearch
  const search = useSyncExternalStore(subscribe, searchSnapshot, searchSnapshot)
  const navigate = useCallback((path: string) => {
    commitHistory(path, 'push')
  }, [])
  const replace = useCallback((path: string) => {
    commitHistory(path, 'replace')
  }, [])
  /** Pop history for back/cancel. Falls back when there is no prior entry. */
  const goBack = useCallback((fallbackPath: string) => {
    if (appHistoryDepth() === 0 || window.history.length <= 1) {
      lastDepth = 1
      commitHistory(fallbackPath, 'replace')
      return
    }
    window.history.back()
  }, [])
  return { pathname, search, navigate, replace, goBack }
}
