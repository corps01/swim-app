import { useEffect, useId, useState, type ReactNode } from 'react'
import { MaterialIcon } from './MaterialIcon'

export interface PopupProps {
  title: string
  description?: string
  initialFocusId?: string
  /** Renders the control that opens the popup. */
  trigger: (open: () => void) => ReactNode
  /** Pass a function when an action inside should also close the popup. */
  children: ReactNode | ((close: () => void) => ReactNode)
}

/** Extra content in a window over the page: a bottom sheet on phones, centered from 640px. */
export function Popup({ title, description, initialFocusId, trigger, children }: PopupProps) {
  const [open, setOpen] = useState(false)
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null)
  const titleId = useId()
  const close = () => dialog?.close()

  useEffect(() => {
    dialog?.showModal()
    const target = initialFocusId ? document.getElementById(initialFocusId) : null
    if (target && dialog?.contains(target)) target.focus()
    else if (dialog && !dialog.contains(document.activeElement)) dialog.focus()
  }, [dialog, initialFocusId])

  return <>
    {trigger(() => setOpen(true))}
    {open && <dialog ref={setDialog} aria-labelledby={titleId} tabIndex={-1}
      onClose={() => setOpen(false)}
      onClick={event => {
        event.stopPropagation()
        if (event.target === event.currentTarget) close()
      }}
      className="popup fixed inset-x-0 bottom-0 top-auto m-0 max-h-[85dvh] w-full max-w-none flex-col overflow-hidden rounded-t-2xl bg-white p-0 text-left outline-none text-text-primary shadow-xl backdrop:bg-primary/40 open:flex sm:inset-0 sm:m-auto sm:h-fit sm:max-w-lg sm:rounded-2xl">
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border py-2 pl-5 pr-2">
        <div className="min-w-0 py-2">
          <h2 id={titleId} className="break-words text-title-lg font-bold">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-slate-600">{description}</p>}
        </div>
        <button type="button" aria-label="Close" onClick={close}
          className="grid size-11 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          <MaterialIcon name="close" size={22} />
        </button>
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {typeof children === 'function' ? children(close) : children}
      </div>
    </dialog>}
  </>
}
