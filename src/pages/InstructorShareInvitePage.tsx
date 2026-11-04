import { useCallback, useEffect, useState } from 'react'
import { Link2, Mail, MessageCircle, Printer, QrCode } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { AppLayout } from '../components/layout'
import { useAuth } from '../hooks/useAuth'
import { useInstructorSwimmers } from '../hooks/useInstructorSwimmers'
import { fetchInstructorClass } from '../lib/api/classes'
import { formatAppError } from '../lib/errors'
import { instructorShareClassPath, instructorSwimmerPath } from '../lib/appNavigation'
import { formatClassCodeDisplay, inviteLinkForClass } from '../lib/instructorInvite'
import type { SwimClass } from '../types/class'
import { Badge, Button, Card, MaterialIcon, ProfileAvatar } from '../components/ui'

interface InstructorShareInvitePageProps {
  classId: string
  onBack: () => void
  onNavigate?: (path: string) => void
}

function InstructorShareInviteContent({
  swimClass,
  onBack,
  onNavigate,
}: {
  swimClass: SwimClass
  onBack: () => void
  onNavigate?: (path: string) => void
}) {
  const { swimmers, loading, error, refresh } = useInstructorSwimmers(swimClass.id)

  const [toast, setToast] = useState<string | null>(null)
  const [qrOpen, setQrOpen] = useState(false)

  const inviteCode = swimClass.class_code
  const inviteLink = inviteLinkForClass(inviteCode)
  const shortCode = formatClassCodeDisplay(inviteCode)
  const capacity = swimClass.max_capacity ?? 8

  const showToast = useCallback((message: string) => {
    setToast(message)
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  async function copyText(text: string, message: string) {
    try {
      await navigator.clipboard.writeText(text)
      showToast(message)
    } catch {
      showToast('Could not copy — try selecting the text manually.')
    }
  }

  function openSms() {
    const body = encodeURIComponent(`Join ${swimClass.name} on SplashPass: ${inviteLink}`)
    window.location.href = `sms:?&body=${body}`
  }

  function openEmail() {
    const subject = encodeURIComponent(`Join ${swimClass.name} on SplashPass`)
    const body = encodeURIComponent(
      `Hi!\n\nJoin our class using this link:\n${inviteLink}\n\nOr enter class code: ${inviteCode}`,
    )
    window.location.href = `mailto:?subject=${subject}&body=${body}`
  }

  return (
    <AppLayout
      title="Share class / invite"
      subtitle="Pool deck active session"
      onBack={onBack}
      variant="flow"
    >
      <div className="flex flex-col gap-4 pb-8">
        <section
          className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-primary via-primary-container to-primary p-4 text-on-primary shadow-[0_4px_20px_-2px_rgba(0,100,124,0.2)]"
        >
          <svg
            className="pointer-events-none absolute -bottom-6 -right-6 size-36 text-on-primary/10"
            viewBox="0 0 100 100"
            fill="currentColor"
            aria-hidden
          >
            <path d="M0,50 C20,30 40,70 60,50 C80,30 100,70 120,50 L120,100 L0,100 Z" />
          </svg>
          <div className="relative z-10 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-primary-fixed/30 bg-primary-fixed/20 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-primary-fixed">
                <span>{shortCode}</span>
              </div>
              <h2 className="text-headline-md font-extrabold leading-tight text-on-primary">
                {swimClass.name}
              </h2>
              {swimClass.schedule_details?.trim() ? (
                <p className="mt-0.5 text-body-sm text-on-primary/80">{swimClass.schedule_details.trim()}</p>
              ) : null}
            </div>
            <div className="shrink-0 rounded-xl border border-on-primary/20 bg-on-primary/10 px-2.5 py-1.5 text-center backdrop-blur-sm">
              <span className="block text-[11px] font-semibold uppercase tracking-tighter text-primary-fixed">
                Enrolled
              </span>
              <span className="text-headline-sm font-extrabold text-on-primary">
                {loading ? '—' : swimmers.length}
                {swimClass.max_capacity != null ? ` / ${capacity}` : ''}
              </span>
            </div>
          </div>
        </section>

        <Card variant="outline" className="rounded-3xl border-outline-variant/30 shadow-[0_4px_20px_-2px_rgba(0,100,124,0.08)]">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div>
              <h3 className="text-headline-md font-extrabold text-on-surface">Share with parents</h3>
              <p className="mt-1 text-body-sm leading-relaxed text-on-surface-variant">
                Parents join using your invite link or 6-character class code.
              </p>
            </div>
            <Badge tone="primary" className="shrink-0 text-[11px] font-bold">Instant sync</Badge>
          </div>

          <div className="mb-4 space-y-2">
            <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low p-3.5 transition-colors">
              <p className="text-label-sm font-bold text-on-surface">Invite link</p>
              <p className="mt-1 break-all text-body-sm text-on-surface-variant">{inviteLink}</p>
            </div>
            <Button
              type="button"
              variant="secondary"
              fullWidth
              className="rounded-2xl bg-surface-container-high shadow-sm"
              onClick={() => void copyText(inviteLink, 'Invite link copied!')}
            >
              <Link2 className="size-4" aria-hidden />
              Copy invite link
            </Button>
          </div>

          <div className="mb-5 space-y-2">
            <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low p-3.5">
              <div className="mb-1 flex items-center justify-between">
                <p className="text-label-sm font-bold text-on-surface">Class code</p>
                <span className="rounded bg-primary-fixed/40 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-on-primary-fixed-variant">
                  6 characters
                </span>
              </div>
              <p className="font-mono text-headline-sm font-bold tracking-widest text-primary">{inviteCode}</p>
              <p className="mt-1 text-[11px] text-on-surface-variant">Display as {shortCode}</p>
            </div>
            <Button
              type="button"
              variant="secondary"
              fullWidth
              className="rounded-2xl bg-surface-container-high shadow-sm"
              onClick={() => void copyText(inviteCode, 'Class code copied!')}
            >
              <MaterialIcon name="content_copy" size={16} />
              Copy class code
            </Button>
          </div>

          <div className="my-4 h-px bg-outline-variant/30" />

          <p className="mb-2.5 text-label-sm font-semibold uppercase tracking-wider text-on-surface-variant">
            Quick deck sharing
          </p>
          <div className="grid grid-cols-4 gap-2 text-center">
            <button
              type="button"
              className="flex flex-col items-center rounded-2xl border border-outline-variant/30 bg-surface-container-low p-2 transition-colors active:scale-[0.97] hover:border-primary/30 hover:bg-primary-fixed/20"
              onClick={openSms}
            >
              <div className="mb-1.5 flex size-10 items-center justify-center rounded-xl bg-secondary text-on-secondary shadow-sm">
                <MessageCircle className="size-5" aria-hidden />
              </div>
              <span className="text-[11px] font-semibold text-on-surface">Message</span>
            </button>
            <button
              type="button"
              className="flex flex-col items-center rounded-2xl border border-outline-variant/30 bg-surface-container-low p-2 transition-colors active:scale-[0.97] hover:border-primary/30 hover:bg-primary-fixed/20"
              onClick={() => setQrOpen(true)}
            >
              <div className="mb-1.5 flex size-10 items-center justify-center rounded-xl bg-primary-container text-on-primary-container shadow-sm">
                <QrCode className="size-5" aria-hidden />
              </div>
              <span className="text-[11px] font-semibold text-on-surface">QR code</span>
            </button>
            <button
              type="button"
              className="flex flex-col items-center rounded-2xl border border-outline-variant/30 bg-surface-container-low p-2 transition-colors active:scale-[0.97] hover:border-primary/30 hover:bg-primary-fixed/20"
              onClick={openEmail}
            >
              <div className="mb-1.5 flex size-10 items-center justify-center rounded-xl bg-on-surface text-surface-container-lowest shadow-sm">
                <Mail className="size-5" aria-hidden />
              </div>
              <span className="text-[11px] font-semibold text-on-surface">Email</span>
            </button>
            <button
              type="button"
              className="flex flex-col items-center rounded-2xl border border-outline-variant/30 bg-surface-container-low p-2 transition-colors active:scale-[0.97] hover:border-primary/30 hover:bg-primary-fixed/20"
              onClick={() => void copyText(inviteLink, 'Invite link copied!')}
            >
              <div className="mb-1.5 flex size-10 items-center justify-center rounded-xl bg-tertiary text-on-tertiary shadow-sm">
                <Printer className="size-5" aria-hidden />
              </div>
              <span className="text-[11px] font-semibold text-on-surface">Print slip</span>
            </button>
          </div>
        </Card>

        <section>
          <div className="mb-2 flex items-center justify-between px-1">
            <h4 className="text-label-sm font-bold uppercase tracking-wider text-on-surface-variant">
              Recent swimmer joins
            </h4>
            <Button variant="ghost" size="sm" className="h-auto text-label-sm" onClick={() => void refresh()}>
              Refresh
            </Button>
          </div>

          {error ? (
            <p className="text-body-sm text-error">{error}</p>
          ) : loading ? (
            <p className="text-body-sm text-on-surface-variant">Loading activity…</p>
          ) : swimmers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-outline-variant/50 bg-surface-container-lowest p-4 text-center text-body-sm text-on-surface-variant">
              No joins yet. Share your link to see parents here.
            </div>
          ) : (
            <ul className="divide-y divide-outline-variant/30 overflow-hidden rounded-2xl border border-outline-variant/30 bg-surface-container-lowest">
              {swimmers.map((row) => (
                <li
                  key={row.childId}
                  className="flex items-center justify-between gap-3 p-3.5 transition-colors hover:bg-surface-container-low/80"
                >
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate?.(
                        instructorSwimmerPath(row.childId, {
                          from: instructorShareClassPath(swimClass.id),
                        }),
                      )
                    }
                    className="flex min-w-0 items-center gap-3 text-left"
                  >
                    <ProfileAvatar name={row.parentName} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-label-md font-bold text-on-surface">{row.parentName}</p>
                      <p className="truncate text-[11px] text-on-surface-variant">
                        {row.firstName}&apos;s parent · Joined via class code
                      </p>
                    </div>
                  </button>
                  <Badge status="completed" size="sm" className="shrink-0 gap-1 font-semibold">
                    <span className="size-1.5 rounded-full bg-secondary" aria-hidden />
                    Verified
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {toast ? (
        <div
          className="pointer-events-none fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-on-surface/95 px-4 py-2.5 text-label-sm font-semibold text-surface-container-lowest shadow-lg backdrop-blur"
          role="status"
        >
          <MaterialIcon name="check_circle" size={16} className="text-secondary-container" filled />
          {toast}
        </div>
      ) : null}

      {qrOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-on-surface/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="qr-dialog-title"
        >
          <div className="relative w-full max-w-sm rounded-t-3xl bg-surface-container-lowest p-6 text-center shadow-xl sm:rounded-3xl">
            <div className="mx-auto mb-4 h-1 w-12 rounded-full bg-outline-variant/50 sm:hidden" aria-hidden />
            <button
              type="button"
              className="absolute right-4 top-4 flex size-8 items-center justify-center rounded-full bg-surface-container-low text-on-surface-variant"
              aria-label="Close"
              onClick={() => setQrOpen(false)}
            >
              ×
            </button>
            <h3 id="qr-dialog-title" className="text-headline-md font-extrabold text-on-surface">
              Scan at pool deck
            </h3>
            <p className="mt-1 text-body-sm text-on-surface-variant">
              Parents can open your invite link or enter class code {inviteCode} in SplashPass.
            </p>
            <div className="mx-auto my-5 inline-block rounded-2xl border-2 border-dashed border-primary/30 bg-white p-4">
              <QRCodeSVG
                value={inviteLink}
                size={160}
                level="M"
                marginSize={2}
                bgColor="#ffffff"
                fgColor="#00647c"
                role="img"
                aria-label={`QR code for invite link to ${swimClass.name}`}
                className="mx-auto"
              />
              <p className="mt-3 font-mono text-headline-sm font-bold tracking-widest text-primary">{shortCode}</p>
            </div>
            <p className="mb-4 text-body-sm text-on-surface-variant">
              Class: <strong className="text-on-surface">{swimClass.name}</strong>
            </p>
            <Button type="button" fullWidth onClick={() => setQrOpen(false)}>Done</Button>
          </div>
        </div>
      ) : null}
    </AppLayout>
  )
}

export function InstructorShareInvitePage({ classId, onBack, onNavigate }: InstructorShareInvitePageProps) {
  const { user } = useAuth()
  const [swimClass, setSwimClass] = useState<SwimClass | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setLoadError(null)
      try {
        const row = await fetchInstructorClass(classId)
        if (!row || row.instructor_id !== user?.id) {
          throw new Error('Class not found.')
        }
        if (!cancelled) setSwimClass(row)
      } catch (err) {
        if (!cancelled) {
          setSwimClass(null)
          setLoadError(formatAppError(err))
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [classId, user?.id])

  if (loading) {
    return (
      <AppLayout title="Share class" onBack={onBack} variant="flow">
        <p className="text-body-md text-on-surface-variant">Loading class…</p>
      </AppLayout>
    )
  }

  if (!swimClass) {
    return (
      <AppLayout title="Share class" onBack={onBack} variant="flow">
        <p className="text-body-md text-error">{loadError ?? 'Could not load class.'}</p>
        <Button type="button" className="mt-4 rounded-full" onClick={onBack}>Back to classes</Button>
      </AppLayout>
    )
  }

  return <InstructorShareInviteContent swimClass={swimClass} onBack={onBack} onNavigate={onNavigate} />
}
