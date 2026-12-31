import { useCallback } from 'react'

/** Preview of a photo that is still on this device. */
export function ProgressPhoto({ blob, alt, className }: { blob: Blob; alt: string; className?: string }) {
  const show = useCallback((image: HTMLImageElement | null) => {
    if (!image) return
    const url = image.src = URL.createObjectURL(blob)
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return <img ref={show} alt={alt} className={className} />
}
