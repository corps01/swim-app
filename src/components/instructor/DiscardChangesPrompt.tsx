import { useEffect, useRef } from 'react'
import { Button } from '../ui'

/** Inline confirmation shown when Back or another choice would lose unsaved work. */
export function DiscardChangesPrompt({ title = 'Discard unsaved changes?', description, confirmLabel = 'Discard changes', onKeep, onDiscard }: {
  title?: string
  description: string
  confirmLabel?: string
  onKeep: () => void
  onDiscard: () => void
}) {
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    section.current?.scrollIntoView({ block: 'center' })
    section.current?.focus({ preventScroll: true })
  }, [])
  return <section ref={section} tabIndex={-1} role="alert" aria-label={title} className="rounded-2xl border border-error/30 bg-error-container/30 p-4 outline-none">
    <h2 className="text-headline-sm text-on-error-container">{title}</h2>
    <p className="mt-1 text-body-sm text-on-error-container">{description}</p>
    <div className="mt-3 flex flex-wrap gap-2">
      <Button type="button" onClick={onKeep}>Keep editing</Button>
      <Button type="button" variant="secondary" onClick={onDiscard}>{confirmLabel}</Button>
    </div>
  </section>
}
