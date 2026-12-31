import { useEffect } from 'react'
import {
  INSTRUCTOR_HOME_PATH,
  canonicalCoursePath,
  PASSWORD_PATH,
  PASSWORD_RECOVERY_PATH,
  matchPublicInstructorPath,
  matchPublicSessionPath,
  instructorCourseDetailPath,
  matchLegacyCourseDetailPath,
  PARENT_WAITLIST_PATH,
  PARENT_ENROLL_PATH,
  parentEnrollPath,
  PARENT_HOME_PATH,
  DEMO_PARENT_PAYMENTS_PATH,
  DEMO_PARENT_PAYMENT_CHECKOUT_PATH,
  SETTINGS_PATH,
  NOTIFICATIONS_PATH,
} from '../lib/appNavigation'
import { clearStoredPendingInviteCode, persistInviteFromCurrentUrl, readPendingInvite } from '../lib/pendingInvite'
import type { AuthUser } from '../lib/auth'

/**
 * Each profile has exactly one `profiles.role` (`parent` | `instructor`). Redirects
 * assume a single active role per account — there is no dual-role switching in the app.
 */
export function getRoleCorrectionPath(
  authReady: boolean,
  user: AuthUser | null,
): string | null {
  if (!authReady || !user) return null

  const pathname = window.location.pathname
  if (matchPublicInstructorPath(pathname) || matchPublicSessionPath(pathname) || pathname === PASSWORD_PATH || pathname === PASSWORD_RECOVERY_PATH || (import.meta.env.DEV && (pathname === DEMO_PARENT_PAYMENTS_PATH || pathname === DEMO_PARENT_PAYMENT_CHECKOUT_PATH))) return null
  const canonicalPath = canonicalCoursePath(pathname, window.location.search)
  if (canonicalPath) return canonicalPath
  const isInstructor = user.role === 'instructor'

  if (isInstructor) {
    const legacyCourseId = matchLegacyCourseDetailPath(pathname)
    if (legacyCourseId) {
      return `${instructorCourseDetailPath(legacyCourseId)}${window.location.search}`
    }
    if (pathname !== SETTINGS_PATH && pathname !== NOTIFICATIONS_PATH && !pathname.startsWith('/instructor')) {
      return INSTRUCTOR_HOME_PATH
    }
  }

  if (!isInstructor && pathname.startsWith('/instructor')) {
    return PARENT_HOME_PATH
  }

  return null
}

/** Read-only: whether parent should be sent to enroll with a pending invite code. */
function readPendingInviteEnrollPath(user: AuthUser | null): string | null {
  if (!user || user.role === 'instructor') return null

  const pathname = window.location.pathname
  if (matchPublicInstructorPath(pathname) || matchPublicSessionPath(pathname) || pathname === PASSWORD_PATH || pathname === PASSWORD_RECOVERY_PATH) return null
  if (pathname === PARENT_WAITLIST_PATH) return null
  const invite = readPendingInvite()
  if (!invite || (pathname === PARENT_ENROLL_PATH && new URLSearchParams(window.location.search).has('invite'))) return null
  return parentEnrollPath({ inviteCode: invite.code, slot: invite.slot ?? undefined })
}

export function useRoleHomeRedirect(options: {
  /** False until the initial Supabase session + profile load has finished. */
  authReady: boolean
  user: AuthUser | null
  pathname: string
  replace: (path: string) => void
}) {
  const { authReady, user, pathname, replace } = options

  useEffect(() => {
    if (!authReady || matchPublicInstructorPath(pathname) || matchPublicSessionPath(pathname) || pathname === PASSWORD_PATH || pathname === PASSWORD_RECOVERY_PATH || (import.meta.env.DEV && (pathname === DEMO_PARENT_PAYMENTS_PATH || pathname === DEMO_PARENT_PAYMENT_CHECKOUT_PATH))) return

    // Once a signed-in parent reaches the invite it lives in the URL. Keeping a second copy
    // would pull every later page load back to it.
    if (user?.role === 'parent' && pathname === PARENT_ENROLL_PATH) {
      if (new URLSearchParams(window.location.search).has('invite')) clearStoredPendingInviteCode()
    } else if (user?.role !== 'instructor') persistInviteFromCurrentUrl()
    if (!user) return

    const roleTarget = getRoleCorrectionPath(true, user)
    if (roleTarget && roleTarget !== pathname) {
      replace(roleTarget)
      return
    }

    const enrollTarget = readPendingInviteEnrollPath(user)
    const current = `${pathname}${window.location.search}`
    if (enrollTarget && enrollTarget !== current) {
      replace(enrollTarget)
    }
  }, [authReady, user, pathname, replace])
}

export function useAuthNavigationGate(authReady: boolean, user: AuthUser | null): {
  blocking: boolean
} {
  if (!authReady) {
    return { blocking: true }
  }

  const roleTarget = getRoleCorrectionPath(authReady, user)
  if (roleTarget && roleTarget !== window.location.pathname) {
    return { blocking: true }
  }

  if (user && user.role !== 'instructor') {
    const enrollTarget = readPendingInviteEnrollPath(user)
    const current = `${window.location.pathname}${window.location.search}`
    if (enrollTarget && enrollTarget !== current) {
      return { blocking: true }
    }
  }

  return { blocking: false }
}
