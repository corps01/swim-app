/** Stable offset so repeated cards have slightly different accent placement. */
export function wavePhaseFor(seed: string | null | undefined, index = 0): number {
  const text = seed || String(index)
  let hash = index * 3
  for (let i = 0; i < text.length; i++) hash += text.charCodeAt(i)
  return hash % 8
}
