import { cn } from '../../lib/cn'

/** Stable offset so repeated cards have slightly different accent placement. */
export function wavePhaseFor(seed: string | null | undefined, index = 0): number {
  const text = seed || String(index)
  let hash = index * 3
  for (let i = 0; i < text.length; i++) hash += text.charCodeAt(i)
  return hash % 8
}

/** Generic decorative accent shapes used behind colorful course headers. */
export function DriftWaves({
  align = 'start',
  colors,
  deep = false,
  phase = 0,
}: {
  align?: 'start' | 'end'
  colors?: [string, string, string]
  deep?: boolean
  phase?: number
}) {
  const [back, mid, front] = colors ?? ['#ffffff', '#ffffff', '#ffffff']
  const offset = (phase % 8) * 3
  const side = align === 'end' ? 'right-[-8rem]' : 'left-[-8rem]'
  const opacity = deep ? 0.28 : 0.14

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <div className={cn('absolute top-[-5rem] size-64 rounded-full blur-3xl', side)} style={{ background: back, opacity, transform: `translateX(${offset}px)` }} />
      <div className={cn('absolute top-8 size-48 rounded-full blur-3xl', align === 'end' ? 'right-8' : 'left-8')} style={{ background: mid, opacity: opacity * 0.75 }} />
      <div className={cn('absolute bottom-[-6rem] size-72 rounded-full blur-3xl', align === 'end' ? 'right-[-4rem]' : 'left-[-4rem]')} style={{ background: front, opacity: opacity * 0.6 }} />
    </div>
  )
}
