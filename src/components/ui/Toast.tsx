import { MaterialIcon } from './MaterialIcon'

/** Short confirmation above the tab bar. The caller clears it after a few seconds. */
export function Toast({ message }: { message: string | null }) {
  return message ? (
    <div role="status" className="pointer-events-none fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-1/2 z-50 flex max-w-[90vw] -translate-x-1/2 items-center gap-2 rounded-full bg-on-surface/95 px-4 py-2.5 text-label-sm font-semibold text-surface-container-lowest shadow-lg md:bottom-8">
      <MaterialIcon name="check_circle" size={16} className="text-secondary-container" filled />
      {message}
    </div>
  ) : null
}
