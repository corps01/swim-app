/** Skip network requests for effects cleaned up in the same turn (including Strict Mode replay).
 * The caller still owns cancellation of any request that has already started. */
export function scheduleRequest(start: () => Promise<void>) {
  let cancelled = false
  queueMicrotask(() => {
    if (!cancelled) void start()
  })
  return () => { cancelled = true }
}
