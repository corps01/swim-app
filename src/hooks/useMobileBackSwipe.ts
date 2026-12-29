import { Capacitor } from '@capacitor/core'
import { useEffect, useEffectEvent } from 'react'

const EDGE_WIDTH = 24
const MIN_DISTANCE = 72
const DIRECTION_THRESHOLD = 12
const HORIZONTAL_RATIO = 1.5
const BLOCKING_OVERLAY = 'dialog[open], [aria-modal="true"]'
const INTERACTIVE_SURFACE = 'input, select, textarea, canvas, [contenteditable], [role="textbox"], [role="slider"], [draggable="true"], .leaflet-container'

function usesBrowserEdgeGesture() {
  // Browsers on iOS and iPadOS handle edge navigation themselves.
  return !Capacitor.isNativePlatform() && (
    /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
}

function isProtectedTarget(target: EventTarget | null) {
  if (!(target instanceof Element) || target.closest(INTERACTIVE_SURFACE)) return true
  for (let element: Element | null = target; element; element = element.parentElement) {
    if (element.scrollWidth <= element.clientWidth) continue
    const { overflowX } = getComputedStyle(element)
    if (overflowX === 'auto' || overflowX === 'scroll') return true
  }
  return false
}

/** Lets touch users invoke the same action as the visible back button. */
export function useMobileBackSwipe(onBack?: () => void) {
  const enabled = Boolean(onBack)
  const goBack = useEffectEvent(() => onBack?.())

  useEffect(() => {
    if (!enabled || usesBrowserEdgeGesture()) return

    const mobile = window.matchMedia('(width < 768px)')
    let start: { id: number; x: number; y: number; url: string } | null = null

    function cancel() {
      start = null
    }

    function handleStart(event: TouchEvent) {
      cancel()
      if (!mobile.matches || event.touches.length !== 1) return
      const touch = event.touches[0]
      if (touch.clientX > EDGE_WIDTH || isProtectedTarget(event.target) || document.querySelector(BLOCKING_OVERLAY)) return
      start = { id: touch.identifier, x: touch.clientX, y: touch.clientY, url: window.location.href }
    }

    function handleMove(event: TouchEvent) {
      if (!start) return
      const touch = event.touches[0]
      if (event.touches.length !== 1 || touch.identifier !== start.id) {
        cancel()
        return
      }
      const dx = touch.clientX - start.x
      const dy = Math.abs(touch.clientY - start.y)
      if (dx < -DIRECTION_THRESHOLD || (dy > DIRECTION_THRESHOLD && dy >= dx)) cancel()
    }

    function handleEnd(event: TouchEvent) {
      const origin = start
      cancel()
      if (!origin || event.touches.length || !mobile.matches || window.location.href !== origin.url) return
      const touch = Array.from(event.changedTouches).find(touch => touch.identifier === origin.id)
      if (!touch || document.querySelector(BLOCKING_OVERLAY) || document.getSelection()?.isCollapsed === false) return
      const dx = touch.clientX - origin.x
      const dy = Math.abs(touch.clientY - origin.y)
      if (dx < MIN_DISTANCE || dx < dy * HORIZONTAL_RATIO) return

      if (event.cancelable) event.preventDefault()
      goBack()
    }

    document.addEventListener('touchstart', handleStart, { capture: true, passive: true })
    document.addEventListener('touchmove', handleMove, { capture: true, passive: true })
    document.addEventListener('touchend', handleEnd, { capture: true })
    document.addEventListener('touchcancel', cancel, true)
    document.addEventListener('contextmenu', cancel, true)
    return () => {
      document.removeEventListener('touchstart', handleStart, true)
      document.removeEventListener('touchmove', handleMove, true)
      document.removeEventListener('touchend', handleEnd, true)
      document.removeEventListener('touchcancel', cancel, true)
      document.removeEventListener('contextmenu', cancel, true)
    }
  }, [enabled])
}
