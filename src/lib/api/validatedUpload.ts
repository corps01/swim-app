import { getSupabaseClient } from '../supabase'

// Keep WebP and SVG selection available without storing active markup or
// requiring a WebP decoder in the edge runtime.
export async function rasterFile(file: File): Promise<File> {
  if (!['image/webp', 'image/svg+xml'].includes(file.type)) return file
  const image = new Image()
  const url = URL.createObjectURL(file)
  try {
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    if (image.naturalWidth * image.naturalHeight > 8_000_000) throw new Error('Choose a smaller image.')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Unable to convert the image.')
    context.drawImage(image, 0, 0)
    const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
    if (!png || png.size > 2097152) throw new Error('Choose an image under 2 MB after PNG conversion.')
    return new File([png], 'image.png', { type: 'image/png' })
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function validatedUpload(bucket: string, path: string, file: Blob, signal?: AbortSignal) {
  const body = new FormData()
  body.set('bucket', bucket)
  body.set('path', path)
  body.set('file', file, 'upload')
  return getSupabaseClient().functions.invoke('validated-upload', { body, signal })
}
