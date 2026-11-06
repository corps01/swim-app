import { useEffect } from 'react'
import {
  INSTRUCTOR_HOME_PATH,
  PASSWORD_PATH,
  PASSWORD_RECOVERY_PATH,
  matchPublicInstructorPath,
  instructorClassDetailPath,
  matchLegacyClassDetailPath,
  PARENT_ENROLL_PATH,
  PARENT_HOME_PATH,
  SETTINGS_PATH,
} from '../lib/appNavigation'
import { normalizeClassCodeInput } from '../lib/classCode'
import {
  getStoredPendingInviteCode,
  getStoredPendingSlot,
  persistInviteFromCurrentUrl,
  setStoredPendingInviteCode,
  setStoredPendingSlot,
} from '../lib/pendingInvite'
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
  if (matchPublicInstructorPath(pathname) || pathname === PASSWORD_PATH || pathname === PASSWORD_RECOVERY_PATH) return null
  const isInstructor = user.role === 'instructor'

  if (isInstructor) {
    const legacyClassId = matchLegacyClassDetailPath(pathname)
    if (legacyClassId) {
      return `${instructorClassDetailPath(legacyClassId)}${window.location.search}`
    }
    if (pathname !== SETTINGS_PATH && !pathname.startsWith('/instructor')) {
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
  if (matchPublicInstructorPath(pathname) || pathname === PASSWORD_PATH || pathname === PASSWORD_RECOVERY_PATH) return null
  const params = new URLSearchParams(window.location.search)
  const urlCode = normalizeClassCodeInput(params.get('invite') ?? '')
  const pending = urlCode || getStoredPendingInviteCode()
  if (!pending) return null

  const onEnrollPath = pathname === PARENT_ENROLL_PATH
  if (onEnrollPath && urlCode === pending) return null

  const slot = urlCode ? (params.get('slot') ?? '') : getStoredPendingSlot()
  const slotQuery = /^\d{4}$/.test(slot) ? `&slot=${slot}` : ''
  return `${PARENT_ENROLL_PATH}?invite=${encodeURIComponent(pending)}${slotQuery}`
}

export function useRoleHomeRedirect(options: {
  /** False until the initial Supabase session + profile load has finished. */
  authReady: boolean
  user: AuthUser | null
  pathname: string
  navigate: (path: string) => void
}) {
  const { authReady, user, pathname, navigate } = options

  useEffect(() => {
    if (!authReady || matchPublicInstructorPath(pathname) || pathname === PASSWORD_PATH || pathname === PASSWORD_RECOVERY_PATH) return

    if (!user) {
      persistInviteFromCurrentUrl()
      return
    }

    const urlParams = new URLSearchParams(window.location.search)
    const fromUrl = urlParams.get('invite')
    if (fromUrl && user.role !== 'instructor') {
      setStoredPendingInviteCode(fromUrl)
      setStoredPendingSlot(urlParams.get('slot'))
    }

    const roleTarget = getRoleCorrectionPath(true, user)
    if (roleTarget && roleTarget !== pathname) {
      navigate(roleTarget)
      return
    }

    const enrollTarget = readPendingInviteEnrollPath(user)
    const current = `${pathname}${window.location.search}`
    if (enrollTarget && enrollTarget !== current) {
      navigate(enrollTarget)
    }
  }, [authReady, user, pathname, navigate])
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
