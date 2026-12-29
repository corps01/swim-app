import { Popover } from '@cladd-ui/react'
import { useEffect, useRef, useState, type KeyboardEventHandler, type MouseEventHandler, type ReactNode } from 'react'
import { ActionButton } from './ActionButton'
import { MaterialIcon } from './MaterialIcon'

interface RecordContextMenuProps {
  label: string
  actions: { label: string; icon?: string; onSelect: () => void }[]
  children: (handlers: {
    onContextMenu: MouseEventHandler<HTMLElement>
    onKeyDown: KeyboardEventHandler<HTMLElement>
  }) => ReactNode
}

const controls = 'button, a[href], summary, [role="button"], [role="link"], [tabindex]:not([tabindex="-1"])'
const preserveNativeMenu = 'input, textarea, select, [contenteditable], [role="textbox"], [role="slider"]'
const margin = 8

function recordTrigger(target: EventTarget, record: HTMLElement) {
  if (!(target instanceof Element) || target.closest(preserveNativeMenu)) return null
  const trigger = record.matches(controls)
    ? record
    : record.querySelector<HTMLElement>('[data-record-context-trigger]') ?? record.querySelector<HTMLElement>(controls)
  const targetControl = target.closest(controls)
  if (targetControl && record.contains(targetControl) && targetControl !== trigger) return null
  return trigger ?? record
}

/** The cursor is a point, so flip the menu when it can't fit to its right or below it. */
function placeMenu(surface: HTMLElement | null, point: { x: number; y: number }) {
  if (!surface) return
  const { clientWidth, clientHeight } = document.documentElement
  const maxX = clientWidth - surface.offsetWidth - margin
  const maxY = clientHeight - surface.offsetHeight - margin
  const x = point.x > maxX ? point.x - surface.offsetWidth : point.x
  const y = point.y > maxY ? point.y - surface.offsetHeight : point.y
  surface.style.left = `${Math.max(margin, Math.min(x, maxX))}px`
  surface.style.top = `${Math.max(margin, Math.min(y, maxY))}px`
}

/** Adds a desktop shortcut to record actions already available in the visible interface. */
export function RecordContextMenu({ label, actions, children }: RecordContextMenuProps) {
  const [opening, setOpening] = useState<{ point: { x: number; y: number }; trigger: HTMLElement } | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  function close(restoreFocus = false) {
    setOpening(null)
    if (restoreFocus) opening?.trigger.focus({ preventScroll: true })
  }

  useEffect(() => {
    if (!opening) return
    function dismiss(event: Event) {
      if (event.target instanceof Node && menuRef.current?.closest('[data-part="content"]')?.contains(event.target)) return
      if (menuRef.current?.contains(document.activeElement)) opening?.trigger.focus({ preventScroll: true })
      setOpening(null)
    }
    window.addEventListener('resize', dismiss)
    window.addEventListener('scroll', dismiss, true)
    return () => {
      window.removeEventListener('resize', dismiss)
      window.removeEventListener('scroll', dismiss, true)
    }
  }, [opening])

  const onContextMenu: MouseEventHandler<HTMLElement> = event => {
    if (event.defaultPrevented || !actions.length || !window.matchMedia('(min-width: 768px) and (any-pointer: fine)').matches) return
    if ('pointerType' in event.nativeEvent && event.nativeEvent.pointerType === 'touch') return
    const trigger = recordTrigger(event.target, event.currentTarget)
    const selection = window.getSelection()
    if (!trigger || (selection && !selection.isCollapsed && event.currentTarget.contains(selection.anchorNode))) return
    event.preventDefault()
    event.stopPropagation()
    setOpening({ point: { x: event.clientX, y: event.clientY }, trigger })
  }

  const onKeyDown: KeyboardEventHandler<HTMLElement> = event => {
    if (event.defaultPrevented || !actions.length || !window.matchMedia('(min-width: 768px)').matches) return
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return
    const trigger = recordTrigger(event.target, event.currentTarget)
    if (!trigger) return
    event.preventDefault()
    event.stopPropagation()
    const rect = trigger.getBoundingClientRect()
    setOpening({ point: { x: rect.left, y: rect.bottom }, trigger })
  }

  const onMenuKeyDown: KeyboardEventHandler<HTMLDivElement> = event => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') event.preventDefault()
      event.stopPropagation()
      close(true)
      return
    }
    const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')]
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    const next = event.key === 'ArrowDown' ? (index + 1) % items.length
      : event.key === 'ArrowUp' ? (index + items.length - 1) % items.length
        : event.key === 'Home' ? 0
          : event.key === 'End' ? items.length - 1 : -1
    if (next < 0) return
    event.preventDefault()
    event.stopPropagation()
    items[next]?.focus()
  }

  const point = opening?.point

  return <>
    {children({ onContextMenu, onKeyDown })}
    {point && (
      <Popover open position="bottom-start" style={{ position: 'fixed' }} ref={surface => placeMenu(surface, point)}
        surfaceLevel={1} variant="solid" outline={false} closeOnEscape={false}
        onOpen={() => menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true })}
        onOpenChange={open => { if (!open) close() }}
        className="!z-[70] !w-52 !rounded-xl border border-border bg-surface-container-lowest motion-reduce:!transition-none"
        contentClassName="!p-1">
        <div ref={menuRef} role="menu" aria-label={label} onKeyDown={onMenuKeyDown} className="grid">
          {actions.map(action => (
            <ActionButton key={action.label} role="menuitem" tabIndex={-1} size="sm" variant="ghost"
              leadingIcon={action.icon ? <MaterialIcon name={action.icon} size={18} /> : undefined}
              className="w-full text-left text-on-surface hover:bg-surface-container focus:bg-surface-container [&>span]:justify-start"
              onClick={() => { close(true); action.onSelect() }}>
              {action.label}
            </ActionButton>
          ))}
        </div>
      </Popover>
    )}
  </>
}
