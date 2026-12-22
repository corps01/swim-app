// Historical logs store full public URLs. Only extract the key, never fetch that URL.
export function progressPhotoPath(childId: string, reference: string): string {
  const key = reference.replace(/^https?:\/\/[^/]+\/storage\/v1\/object\/public\/progress-photos\//, '')
  const [folder, file, ...extra] = key.split('/')
  if (folder !== childId || extra.length || !file || !/^[\w-]+\.(jpe?g|webp|png)$/i.test(file)) {
    throw new Error('Invalid progress photo path.')
  }
  return key
}
