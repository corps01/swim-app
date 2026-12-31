import { storedUserId } from './api/auth'
import { ProgressPostError, confirmedUserId, insertProgressLog, progressLogExists, uploadProgressPhoto } from './api/progressLogs'
import { removeUploadedProgressPhoto } from './api/uploadProgressPhoto'
import { isNetworkError, isOnline, subscribeOnline } from './network'

// Progress notes wait in IndexedDB until the server has them. Nothing here grants access: every upload and
// post is checked by the server again, for the account that wrote the note and only while it is signed in.

export const MAX_PHOTOS = 5
export const MAX_UNSENT = 40
const DAY = 86_400_000
const KEEP_POSTED = DAY
const KEEP_ROSTER = 14 * DAY
const MAX_TRIES = 8

export interface OutboxPhoto {
  id: string
  name: string
  blob: Blob
  /** Private Storage path, once this photo is up. */
  path: string | null
}
export interface OutboxNote {
  /** Becomes progress_logs.id. */
  id: string
  ownerId: string
  childId: string
  courseId: string | null
  date: string | null
  studentName: string
  courseName: string
  note: string
  photos: OutboxPhoto[]
  photoConsent: boolean
  /** `discarded` stays only until its uploaded photos are removed. */
  state: 'draft' | 'queued' | 'uploading' | 'failed' | 'synced' | 'discarded'
  error: string | null
  /** The post itself is being sent, so it can no longer be taken back. */
  posting: boolean
  /** A post was sent and its answer was lost. */
  maybePosted: boolean
  tries: number
  /** Null while failed: waits for the instructor. */
  nextTryAt: number | null
  writtenAt: number
  updatedAt: number
}
export interface CachedRoster { courseName: string; schedule: string; students: Array<{ childId: string; firstName: string; lastName: string }> }

/** Wording for the person; anything else thrown here is a storage or programming fault. */
export class OutboxError extends Error {}

// Storage

let connection: Promise<IDBDatabase> | null = null
function open() {
  return connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('deepgoal-outbox', 1)
    request.onupgradeneeded = () => {
      const db = request.result
      db.createObjectStore('notes', { keyPath: 'id' }).createIndex('owner', 'ownerId')
      db.createObjectStore('rosters', { keyPath: 'key' }).createIndex('owner', 'ownerId')
      db.createObjectStore('leases', { keyPath: 'name' })
    }
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => { db.close(); connection = null }
      db.onclose = () => { connection = null }
      resolve(db)
    }
    request.onerror = () => reject(request.error)
  }).catch(error => { connection = null; throw error })
}

type StoreName = 'notes' | 'rosters' | 'leases'
/** One transaction. `work` answers through `done`; a throw inside it undoes the write. */
async function transact<T>(name: StoreName, mode: IDBTransactionMode, work: (store: IDBObjectStore, done: (value: T) => void, guard: (step: () => void) => () => void) => void): Promise<T> {
  const db = await open()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(name, mode)
    let value: T, problem: unknown
    const guard = (step: () => void) => () => { try { step() } catch (error) { problem = error; tx.abort() } }
    tx.oncomplete = () => resolve(value)
    tx.onabort = () => reject(problem ?? tx.error)
    guard(() => work(tx.objectStore(name), result => { value = result }, guard))()
  })
}

const listeners = new Set<() => void>()
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('deepgoal-outbox')
if (channel) channel.onmessage = () => listeners.forEach(listener => listener())
function announce() {
  listeners.forEach(listener => listener())
  channel?.postMessage(null)
}
export function subscribeOutbox(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

const everyNote = (ownerId: string) => transact<OutboxNote[]>('notes', 'readonly', (store, done, guard) => {
  const request = store.index('owner').getAll(ownerId)
  request.onsuccess = guard(() => done(request.result))
})
/** This account's drafts, waiting notes and recent posts, newest first. */
export const listNotes = async (ownerId: string) => (await everyNote(ownerId)).filter(note => note.state !== 'discarded').sort((a, b) => b.updatedAt - a.updatedAt)
export const isUnsent = (note: OutboxNote) => note.state === 'queued' || note.state === 'uploading' || note.state === 'failed'

/** Read, change and write one note at once. `edit` returns null to delete it. Resolves to null when the note is gone. */
async function change(ownerId: string, id: string, edit: (note: OutboxNote) => OutboxNote | null): Promise<OutboxNote | null> {
  const result = await transact<OutboxNote | null>('notes', 'readwrite', (store, done, guard) => {
    const request = store.get(id)
    request.onsuccess = guard(() => {
      const note = request.result as OutboxNote | undefined
      done(null)
      if (!note || note.ownerId !== ownerId || note.state === 'discarded') return
      const next = edit(note)
      if (next) store.put(next); else store.delete(id)
      done(next)
    })
  })
  announce()
  return result
}

function storageMessage(error: unknown): OutboxError {
  if (error instanceof OutboxError) return error
  console.error('Outbox storage problem:', error)
  return new OutboxError((error as DOMException | null)?.name === 'QuotaExceededError'
    ? 'This device is out of storage, so this draft isn’t saved. Remove a photo or free some space.'
    : 'This device can’t save drafts, so this one is lost if you close the app.')
}

export const findDraft = async (ownerId: string, childId: string, courseId: string | null) =>
  (await listNotes(ownerId)).find(note => note.state === 'draft' && note.childId === childId && note.courseId === courseId) ?? null

/** Save the open draft. Resolves to false when it was already sent or discarded in another tab. */
export async function saveDraft(draft: OutboxNote, known: boolean): Promise<boolean> {
  try {
    const bytes = draft.photos.reduce((sum, photo) => sum + photo.blob.size, 0)
    if (bytes) {
      void navigator.storage?.persist?.().catch(() => false)
      const room = await navigator.storage?.estimate?.().catch(() => null)
      if (room?.quota != null && room.quota - (room.usage ?? 0) < bytes) throw new DOMException('No room', 'QuotaExceededError')
    }
    const saved = await transact<boolean>('notes', 'readwrite', (store, done, guard) => {
      const request = store.index('owner').getAll(draft.ownerId)
      request.onsuccess = guard(() => {
        const notes = request.result as OutboxNote[], existing = notes.find(note => note.id === draft.id)
        if (existing ? existing.state !== 'draft' : known) return done(false)
        if (!existing && notes.filter(note => note.state === 'draft' || isUnsent(note)).length >= MAX_UNSENT)
          throw new OutboxError(`This device already holds ${MAX_UNSENT} unsent notes. Send or discard one to save this draft.`)
        store.put({ ...draft, updatedAt: Date.now() })
        done(true)
      })
    })
    announce()
    return saved
  } catch (error) { throw storageMessage(error) }
}

/** Hand a saved draft over for sending. False when it is no longer a draft. */
export async function queueDraft(ownerId: string, id: string): Promise<boolean> {
  try {
    let queued = false
    await change(ownerId, id, note => {
      queued = note.state === 'draft'
      return queued ? { ...note, state: 'queued', error: null, tries: 0, nextTryAt: 0, writtenAt: Date.now(), updatedAt: Date.now() } : note
    })
    return queued
  } catch (error) { throw storageMessage(error) }
}

export async function retryNote(ownerId: string, id: string) {
  await change(ownerId, id, note => note.state === 'failed' || note.state === 'queued' ? { ...note, state: 'queued', error: null, tries: 0, nextTryAt: 0 } : note)
  await syncOutbox(true)
}

const TOO_LATE = 'This note is being posted now.'
/** Turn a waiting note back into a draft. */
export async function editNote(ownerId: string, id: string) {
  await change(ownerId, id, note => {
    if (note.posting || note.state === 'uploading') throw new OutboxError(TOO_LATE)
    if (note.maybePosted) throw new OutboxError('This note may already be posted. Try sending it again first.')
    return note.state === 'synced' ? note : { ...note, state: 'draft', error: null, updatedAt: Date.now() }
  })
}

/** Remove a note and the photos it already uploaded. Resolves to 'posted' when the note had in fact arrived. */
export async function discardNote(ownerId: string, id: string): Promise<'discarded' | 'posted'> {
  const note = (await everyNote(ownerId)).find(row => row.id === id)
  if (note?.maybePosted) {
    const arrived = await progressLogExists({ id, instructorId: ownerId, childId: note.childId }).catch(() => {
      throw new OutboxError('This note may already be posted. Connect to check before discarding it.')
    })
    if (arrived) { await change(ownerId, id, posted); return 'posted' }
  }
  await change(ownerId, id, row => {
    if (row.posting || row.maybePosted && !note?.maybePosted) throw new OutboxError(TOO_LATE)
    return row.photos.some(photo => photo.path) ? leftover(row) : null
  })
  void syncOutbox(true)
  return 'discarded'
}

const leftover = (note: OutboxNote): OutboxNote => ({ ...note, state: 'discarded', note: '', studentName: '', courseName: '', error: null,
  photos: note.photos.filter(photo => photo.path).map(photo => ({ ...photo, name: '', blob: new Blob() })), updatedAt: Date.now() })
const posted = (note: OutboxNote): OutboxNote => ({ ...note, state: 'synced', photos: [], error: null, posting: false, maybePosted: false, nextTryAt: null, updatedAt: Date.now() })

/** Remember an uploaded photo no post uses, so it is removed when there is a connection. */
export async function dropUpload(note: OutboxNote, path: string) {
  await transact<void>('notes', 'readwrite', store => {
    store.put(leftover({ ...note, id: crypto.randomUUID(), photos: [{ id: crypto.randomUUID(), name: '', blob: new Blob(), path }] }))
  })
}

// Names only, so a note can be written for the right student without a connection.
const rosterKey = (ownerId: string, courseId: string | null, date: string | null) => [ownerId, courseId ?? '', date ?? ''].join('|')
export async function cacheRoster(ownerId: string, courseId: string | null, date: string | null, { courseName, schedule, students }: CachedRoster) {
  await transact<void>('rosters', 'readwrite', (store, _, guard) => {
    const request = store.index('owner').getAll(ownerId)
    request.onsuccess = guard(() => {
      for (const row of request.result) if (row.savedAt < Date.now() - KEEP_ROSTER) store.delete(row.key)
      store.put({ key: rosterKey(ownerId, courseId, date), ownerId, savedAt: Date.now(), courseName, schedule, students })
    })
  })
}
export const cachedRoster = (ownerId: string, courseId: string | null, date: string | null) => transact<CachedRoster | null>('rosters', 'readonly', (store, done, guard) => {
  const request = store.get(rosterKey(ownerId, courseId, date))
  request.onsuccess = guard(() => done(request.result ?? null))
})
export const clearRosters = (ownerId: string) => transact<void>('rosters', 'readwrite', (store, _, guard) => {
  const request = store.index('owner').getAllKeys(ownerId)
  request.onsuccess = guard(() => request.result.forEach(key => store.delete(key)))
})

// Sending

let active: string | null = null
class AccountChanged extends Error {}
class TakenBack extends Error {}
const assertAccount = (ownerId: string) => { if (active !== ownerId || storedUserId() !== ownerId) throw new AccountChanged() }

type Save = (edit: (note: OutboxNote) => OutboxNote) => Promise<OutboxNote | null>
/** Upload what is missing, then post once. `save` records each step and returns null when the note was discarded meanwhile. */
async function deliver(start: OutboxNote, save: Save) {
  const { ownerId, childId } = start
  assertAccount(ownerId)
  if (await confirmedUserId() !== ownerId) throw new AccountChanged()
  let note = await save(row => ({ ...row, state: 'uploading', error: null }))
  for (const photo of note?.photos ?? []) {
    if (photo.path) continue
    assertAccount(ownerId)
    const path = await uploadProgressPhoto(childId, photo.blob)
    // Sent under whichever account was signed in at that moment, so it cannot be trusted as this owner's.
    if (storedUserId() !== ownerId) { await dropUpload(start, path); throw new AccountChanged() }
    note = await save(row => ({ ...row, photos: row.photos.map(item => item.id === photo.id ? { ...item, path } : item) }))
    if (!note) return dropUpload(start, path)
  }
  if (!note) return
  if (note.photos.length && await confirmedUserId() !== ownerId) throw new AccountChanged()
  assertAccount(ownerId)
  const before = note.maybePosted
  note = await save(row => ({ ...row, posting: true, maybePosted: true }))
  if (!note) return
  try {
    await insertProgressLog({
      id: note.id, instructorId: ownerId, childId, courseId: note.courseId, note: note.note, photoPaths: note.photos.map(photo => photo.path!),
      createdAt: Date.now() - note.writtenAt > 120_000 ? new Date(note.writtenAt).toISOString() : undefined,
    })
  } catch (error) {
    const refused = error instanceof ProgressPostError && ['signin', 'denied', 'attachment', 'invalid'].includes(error.kind)
    await save(row => ({ ...row, posting: false, maybePosted: refused ? before && error.kind === 'signin' : true }))
    throw error
  }
  await save(posted)
}

const kindOf = (error: unknown) => error instanceof ProgressPostError ? error.kind : isNetworkError(error) ? 'network' : 'busy'
const backoff = (tries: number) => Date.now() + Math.min(5_000 * 2 ** tries, 300_000)
/** State after a failed attempt. A refusal waits for the instructor; the rest is tried again. */
function failed(note: OutboxNote, error: unknown): OutboxNote {
  if (error instanceof AccountChanged) return { ...note, state: 'queued', nextTryAt: backoff(0) }
  const kind = kindOf(error), tries = note.tries + 1
  if (kind === 'network') return { ...note, state: 'queued', tries: Math.min(tries, MAX_TRIES), nextTryAt: backoff(note.tries) }
  if (kind === 'signin') return { ...note, state: 'queued', error: 'Sign in again to send this note.', nextTryAt: backoff(MAX_TRIES) }
  if (kind === 'busy' || kind === 'attachment') return { ...note, state: 'failed', tries, nextTryAt: tries < MAX_TRIES ? backoff(note.tries) : null,
    // A photo the server no longer accepts as attached is uploaded again.
    photos: kind === 'attachment' ? note.photos.map(photo => ({ ...photo, path: null })) : note.photos,
    error: tries < MAX_TRIES ? 'The server couldn’t take it yet. It will be sent again shortly.' : 'The server couldn’t take it. Try again later.' }
  return { ...note, state: 'failed', tries, nextTryAt: null, error: kind === 'denied' ? `You no longer have access to post for ${note.studentName}. This note is still saved here.`
    : kind === 'photo' ? 'A photo wasn’t accepted. Edit the note and remove it.' : 'This note wasn’t accepted. Edit it and try again.' }
}
/** What to tell the instructor about a failed direct post. */
export const postErrorText = (note: OutboxNote, error: unknown) => failed(note, error).error ?? 'You’re offline. Reconnect to post this note.'

/** Post without saving first, for a device that cannot store drafts. The caller keeps the returned note for a retry. */
export const postDirectly = (note: OutboxNote, keep: (note: OutboxNote) => void) => {
  let current: OutboxNote = { ...note, writtenAt: Date.now() }
  return deliver(current, async edit => { current = edit(current); keep(current); return current })
}

/** One sender per account across tabs. Without Web Locks a short lease in IndexedDB does the same. */
async function exclusively(name: string, work: (renew: () => Promise<void>) => Promise<void>) {
  if (navigator.locks) return void await navigator.locks.request(`deepgoal-outbox:${name}`, () => work(async () => {}))
  const holder = crypto.randomUUID()
  const claim = () => transact<boolean>('leases', 'readwrite', (store, done, guard) => {
    const request = store.get(name)
    request.onsuccess = guard(() => {
      const free = !request.result || request.result.holder === holder || request.result.until < Date.now()
      if (free) store.put({ name, holder, until: Date.now() + 120_000 })
      done(free)
    })
  })
  if (!await claim()) return
  const beat = setInterval(() => void claim().catch(() => undefined), 30_000)
  try { await work(async () => { if (!await claim()) throw new AccountChanged() }) } finally {
    clearInterval(beat)
    await transact<void>('leases', 'readwrite', store => { store.delete(name) })
  }
}

async function run(ownerId: string, force: boolean) {
  await exclusively(ownerId, async renew => {
    // Only the sender sets these, so anything found now was cut off by a restart or an account change.
    for (const note of await everyNote(ownerId)) {
      if (note.state === 'uploading' || note.posting) await change(ownerId, note.id, row => ({ ...row, state: 'queued', posting: false }))
      if (note.state === 'synced' && note.updatedAt < Date.now() - KEEP_POSTED) await change(ownerId, note.id, () => null)
    }
    if (!navigator.onLine) return
    const tried = new Set<string>()
    for (;;) {
      if (active !== ownerId) return
      const next = (await everyNote(ownerId)).filter(note => !tried.has(note.id) && (note.state === 'queued' || note.state === 'failed')
        && note.nextTryAt !== null && (force || note.nextTryAt <= Date.now())).sort((a, b) => a.writtenAt - b.writtenAt)[0]
      if (!next) break
      tried.add(next.id)
      await renew()
      const sending = (edit: (note: OutboxNote) => OutboxNote) => change(ownerId, next.id, note => {
        if (note.state === 'draft') throw new TakenBack()
        return edit(note)
      })
      try { await deliver(next, sending) } catch (error) {
        if (error instanceof TakenBack) continue
        await change(ownerId, next.id, note => failed(note, error))
        if (error instanceof AccountChanged || ['network', 'signin'].includes(kindOf(error))) return
      }
    }
    for (const note of (await everyNote(ownerId)).filter(row => row.state === 'discarded')) {
      if (active !== ownerId) return
      try { for (const photo of note.photos) if (photo.path) await removeUploadedProgressPhoto(photo.path) } catch {
        if (note.updatedAt > Date.now() - KEEP_ROSTER) continue
      }
      await transact<void>('notes', 'readwrite', store => { store.delete(note.id) })
    }
  })
}

let running: Promise<void> | null = null, again = false, forced = false, timer = 0
async function schedule() {
  clearTimeout(timer)
  if (!active) return
  const times = (await everyNote(active)).flatMap(note => (note.state === 'queued' || note.state === 'failed') && note.nextTryAt !== null ? [note.nextTryAt] : [])
  if (times.length) timer = window.setTimeout(() => void syncOutbox(), Math.max(Math.min(...times) - Date.now(), 1_000))
}
/** Send everything that is due. `force` also sends notes that are waiting between attempts. */
export function syncOutbox(force = false): Promise<void> {
  forced ||= force
  again = true
  return running ??= (async () => {
    try {
      while (again && active) {
        const now = forced
        again = forced = false
        await run(active, now)
      }
    } catch (error) { console.error('Outbox problem:', error) } finally { running = null }
    if (navigator.onLine) await schedule().catch(() => undefined)
  })()
}

/** Send this account's notes while it is signed in. Returns the function that stops it. */
export function startOutbox(ownerId: string) {
  active = ownerId
  void syncOutbox(true)
  const stop = subscribeOnline(() => { if (isOnline()) void syncOutbox(true) })
  return () => { stop(); clearTimeout(timer); if (active === ownerId) active = null }
}
