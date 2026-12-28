import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import {
  INSTRUCTOR_ACCOUNT_PATH, INSTRUCTOR_COURSES_PATH, INSTRUCTOR_HOME_PATH, INSTRUCTOR_PAYMENTS_PATH, INSTRUCTOR_SWIMMERS_PATH,
  PARENT_ACCOUNT_PATH, PARENT_COURSES_PATH, PARENT_HOME_PATH, PARENT_PAYMENTS_PATH, PARENT_SWIMMERS_PATH,
} from './appNavigation'

type PageMotion = 'fade' | 'forward' | 'back' | 'none'

const tabPaths = new Set([
  INSTRUCTOR_ACCOUNT_PATH, INSTRUCTOR_COURSES_PATH, INSTRUCTOR_HOME_PATH, INSTRUCTOR_PAYMENTS_PATH, INSTRUCTOR_SWIMMERS_PATH,
  PARENT_ACCOUNT_PATH, PARENT_COURSES_PATH, PARENT_HOME_PATH, PARENT_PAYMENTS_PATH, PARENT_SWIMMERS_PATH,
])

let next: PageMotion = 'fade'

/** Records how the next screen should enter. Tabs are peers, so they fade. */
export function setPageMotion(depthChange: number, pathname: string) {
  if (depthChange < 0) next = 'back'
  else if (depthChange > 0) next = tabPaths.has(pathname) ? 'fade' : 'forward'
}

/** Entry class for a page's main element, fixed for that mount so data updates never replay it. */
export function usePageMotion(hasFixedBar = false) {
  const [motion] = useState(next)
  // A loading fallback and its screen both mount a shell; only the first one moves.
  useEffect(() => { next = 'none' }, [])
  // Moving an ancestor would drag a bar fixed inside the page, so those pages fade.
  return motion === 'none' ? '' : `page-${hasFixedBar ? 'fade' : motion}`
}

export function scrollBehavior(): ScrollBehavior {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
}

/** A light tick when a button is tapped in the Android app. */
export function enableTapFeedback() {
  if (Capacitor.getPlatform() !== 'android') return
  document.addEventListener('click', event => {
    if (event.target instanceof Element && event.target.closest('button:not(:disabled)')) navigator.vibrate?.(8)
  }, true)
}
