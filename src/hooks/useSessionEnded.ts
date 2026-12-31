import { useEffect, useState } from 'react'

/** True once the Session has ended, also when that happens while the screen is open. */
export function useSessionEnded(endsAt: string) {
  const end = new Date(endsAt).getTime()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const wait = end - Date.now()
    if (wait <= 0 || wait > 86_400_000) return
    const timer = setTimeout(() => setNow(Date.now()), wait + 500)
    return () => clearTimeout(timer)
  }, [end, now])
  return now >= end
}
