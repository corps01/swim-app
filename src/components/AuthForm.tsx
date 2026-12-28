import { readInviteCodeFromLocation } from '../lib/courseCode'
import { PARENT_WAITLIST_PATH, BOOKING_REVIEW_PATH, waitlistInstructor, INSTRUCTOR_BRANDING_PATH, PASSWORD_RECOVERY_PATH } from '../lib/appNavigation'
import { useAppPath } from '../hooks/useAppPath'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useAuth } from '../hooks/useAuth'
import { resendConfirmation } from '../lib/api/auth'
import { cn } from '../lib/cn'
import type { UserRole } from '../types/database'
import { BrandMark } from './layout'
import { TestPaymentNotice } from './payments/TestPaymentNotice'
import { Button, Card, Input, MaterialIcon } from './ui'

// Google and Facebook are off in Supabase Auth. Enable both there before turning this on.
const SOCIAL_SIGN_IN_READY: boolean = false

type AuthMode = 'sign-in' | 'sign-up'
const INSTRUCTOR_BRANDING_ONBOARDING_KEY = 'splashpass:instructor-branding-onboarding'

// Both copies share a grid cell so wrapping never moves the form when roles change.
function StableRoleCopy({ isParent, parent, instructor }: {
  isParent: boolean
  parent: ReactNode
  instructor: ReactNode
}) {
  return (
    <span className="grid">
      <span className={cn('col-start-1 row-start-1', !isParent && 'invisible')} aria-hidden={!isParent}>
        {parent}
      </span>
      <span className={cn('col-start-1 row-start-1', isParent && 'invisible')} aria-hidden={isParent}>
        {instructor}
      </span>
    </span>
  )
}

function roleTabClass(selected: boolean, tone: 'parent' | 'instructor') {
  return cn(
    'flex flex-1 items-center justify-center gap-2 rounded px-3 py-3 text-label-lg transition-all',
    selected && tone === 'parent' && 'bg-surface-container-lowest text-primary shadow-sm',
    selected && tone === 'instructor' && 'bg-secondary-container text-on-secondary-container shadow-sm',
    !selected && 'text-on-surface-variant hover:text-on-surface',
  )
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" className="size-5 shrink-0" viewBox="2 2 20 20">
      <path fill="#4285F4" d="M21.35 12.27c0-.79-.07-1.54-.23-2.27H12v4.3h5.22a4.46 4.46 0 0 1-1.94 2.92v2.42h3.14c1.84-1.69 2.93-4.18 2.93-7.37Z" />
      <path fill="#34A853" d="M12 21.5c2.63 0 4.84-.87 6.45-2.36l-3.14-2.42c-.87.58-1.98.92-3.31.92-2.54 0-4.69-1.72-5.46-4.03H3.29v2.5A9.75 9.75 0 0 0 12 21.5Z" />
      <path fill="#FBBC05" d="M6.54 13.61a5.86 5.86 0 0 1 0-3.22v-2.5H3.29a9.76 9.76 0 0 0 0 8.22l3.25-2.5Z" />
      <path fill="#EA4335" d="M12 6.36c1.43 0 2.71.49 3.72 1.45l2.79-2.79C16.83 3.42 14.63 2.5 12 2.5a9.75 9.75 0 0 0-8.71 5.39l3.25 2.5C7.31 8.08 9.46 6.36 12 6.36Z" />
    </svg>
  )
}

function FacebookMark() {
  return (
    <svg aria-hidden="true" className="size-5 shrink-0" viewBox="0 0 24 24">
      <path fill="#1877F2" d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.09 4.39 23.08 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.04 1.79-4.72 4.54-4.72 1.31 0 2.68.24 2.68.24v2.96h-1.51c-1.49 0-1.95.93-1.95 1.88v2.3h3.32l-.53 3.49h-2.79V24C19.61 23.08 24 18.09 24 12.07Z" />
    </svg>
  )
}

export function AuthForm() {
  const { navigate } = useAppPath()
  const { signIn, signInWithProvider, signUp } = useAuth()
  const [mode, setMode] = useState<AuthMode>(() => new URLSearchParams(window.location.search).get('auth') === 'sign-up' ? 'sign-up' : 'sign-in')
  const [accepted, setAccepted] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [role, setRole] = useState<UserRole>('parent')
  const [error, setError] = useState<string | null>(() =>
    new URLSearchParams(window.location.hash.slice(1)).get('error_description')
      ? 'Sign-in could not be completed. Please try again.' : null
  )
  const [confirmationSent, setConfirmationSent] = useState(false)
  const [resend, setResend] = useState<'ready' | 'sending' | 'sent'>('ready')
  const [loading, setLoading] = useState(false)
  const [providerLoading, setProviderLoading] = useState<'google' | 'facebook' | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({})

  const isParent = role === 'parent'
  const signingUp = mode === 'sign-up'
  const inviteCode = readInviteCodeFromLocation()
  const booking = window.location.pathname === BOOKING_REVIEW_PATH
  const waitlist = window.location.pathname === PARENT_WAITLIST_PATH && waitlistInstructor(window.location.search)

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const oauthError = params.get('error_description')
    if (oauthError) {
      window.history.replaceState({}, document.title, `${window.location.pathname}${window.location.search}`)
    }
  }, [])

  async function handleProviderSignIn(provider: 'google' | 'facebook') {
    setError(null)
    setProviderLoading(provider)
    try {
      await signInWithProvider(provider, role)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Authentication failed.'
      setError(message)
      setProviderLoading(null)
    }
  }

  useEffect(() => {
    if (resend !== 'sent') return
    const timer = window.setTimeout(() => setResend('ready'), 60_000)
    return () => window.clearTimeout(timer)
  }, [resend])

  async function handleResend() {
    setError(null)
    setResend('sending')
    try {
      await resendConfirmation(email, role)
      setResend('sent')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The email could not be sent.')
      setResend('ready')
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (signingUp && !accepted) {
      setError('Review the policies and confirm your agreement to create an account.')
      return
    }
    setConfirmationSent(false)
    setLoading(true)

    const emailClean = email.replace(/\s/g, '').trim()
    const passwordClean = password
    const nameClean = fullName.trim().replace(/\s+/g, ' ')

    setEmail(emailClean)
    setPassword(passwordClean)
    if (signingUp) setFullName(nameClean)

    const nextFieldErrors: { email?: string; password?: string } = {}
    if (!emailClean) nextFieldErrors.email = 'Email is required.'
    else if (!/^\S+@\S+\.\S+$/.test(emailClean)) nextFieldErrors.email = 'Enter a valid email address.'
    if (!passwordClean) nextFieldErrors.password = 'Password is required.'
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors)
      setLoading(false)
      return
    }
    setFieldErrors({})

    try {
      if (signingUp && !nameClean) throw new Error('Your name is required.')
      if (signingUp) {
        const result = await signUp(nameClean, emailClean, passwordClean, role)
        if (result.needsEmailConfirmation) {
          if (role === 'instructor') window.localStorage.setItem(INSTRUCTOR_BRANDING_ONBOARDING_KEY, '1')
          setConfirmationSent(true)
          setAccepted(false)
          setMode('sign-in')
        } else if (role === 'instructor') {
          navigate(INSTRUCTOR_BRANDING_PATH)
        }
      } else {
        await signIn(emailClean, passwordClean)
        if (window.localStorage.getItem(INSTRUCTOR_BRANDING_ONBOARDING_KEY) === '1') {
          window.localStorage.removeItem(INSTRUCTOR_BRANDING_ONBOARDING_KEY)
          navigate(INSTRUCTOR_BRANDING_PATH)
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Authentication failed.'
      setError(message)
    } finally {
      setLoading(false)
    }
  }

  const blobs = isParent
    ? [
        'bg-[#b7eaff]/45',
        'bg-[#007f9d]/30',
        'bg-[#b7eaff]/35',
        'bg-[#00647c]/15',
        'bg-[#6cd3f7]/40',
      ]
    : [
        'bg-[#6cf8bb]/80',
        'bg-[#6ffbbe]/55',
        'bg-[#6cf8bb]/50',
        'bg-[#4edea3]/45',
        'bg-[#6cf8bb]/40',
      ]

  return (
    <>
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden>
      <div className={cn('-left-16 -top-24 h-64 w-64 rounded-full blur-3xl transition-colors', blobs[0], 'absolute')} />
      <div className={cn('-right-10 top-16 h-52 w-52 rounded-full blur-3xl transition-colors', blobs[1], 'absolute')} />
      <div className={cn('left-1/3 top-1/2 h-40 w-40 rounded-full blur-2xl transition-colors', blobs[2], 'absolute')} />
      <div className={cn('-bottom-16 left-8 h-56 w-56 rounded-full blur-3xl transition-colors', blobs[3], 'absolute')} />
      <div className={cn('-right-8 bottom-24 h-48 w-48 rounded-full blur-3xl transition-colors', blobs[4], 'absolute')} />
    </div>
    <div className="auth-restore relative z-10 flex min-w-0 flex-col pb-3">
      <div className="mt-1 mb-3 flex flex-col items-center text-center">
        <BrandMark size="sm" className="mb-1" />
        <h1 className="text-headline-lg-mobile tracking-tight text-on-surface">Deep Goal</h1>
        <p className="mt-0.5 max-w-xs text-body-md text-on-surface-variant">
          <StableRoleCopy
            isParent={isParent}
            parent={waitlist
              ? `${signingUp ? 'Create a parent account' : 'Sign in'} to join the instructor’s waitlist and choose opening alerts.`
              : booking
              ? `${signingUp ? 'Create a parent account' : 'Sign in'} to request this time. We’ll bring you straight back to it.`
              : inviteCode
              ? `${signingUp ? 'Create a parent account' : 'Sign in'} to review course ${inviteCode} before enrolling.`
              : signingUp
              ? 'Create your account, then find a course or use your instructor’s code.'
              : 'Sign in to see your family’s courses, forms and updates.'}
            instructor={signingUp
              ? 'Create your instructor account, then add a course and share it with families.'
              : 'Sign in to see your calendar, courses and students.'}
          />
        </p>
      </div>

      <div className="mb-3 flex items-center rounded-lg bg-surface-container-low p-1 shadow-sm" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={isParent}
          className={roleTabClass(isParent, 'parent')}
          onClick={() => setRole('parent')}
        >
          <MaterialIcon name="diversity_1" filled size={19} />
          Parent
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={!isParent}
          className={roleTabClass(!isParent, 'instructor')}
          onClick={() => setRole('instructor')}
        >
          <MaterialIcon name="sports" size={19} />
          Instructor
        </button>
      </div>

      <Card
        className={cn(
          'auth-credentials-card gap-4 p-4 transition-colors sm:p-5',
          !isParent && 'bg-secondary-container',
        )}
      >
        <form className="flex min-w-0 flex-col gap-4" onSubmit={handleSubmit} noValidate>
          <div className="flex items-start gap-3">
            <span
              className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', isParent ? 'bg-primary' : 'bg-secondary')}
              aria-hidden
            />
            <div className="min-w-0">
              <h2 className="text-title-lg text-on-surface">
                {isParent ? 'Family access' : 'Instructor access'}
              </h2>
              <p className="mt-0.5 text-body-sm text-on-surface-variant">
                {signingUp ? 'Create your account to get started.' : 'Sign in with your email and password.'}
              </p>
            </div>
          </div>

          {signingUp ? (
            <TestPaymentNotice title="This is a demo">
              Use made-up student names, birth dates, health answers and photos. Payments are tests, and no real money moves.
            </TestPaymentNotice>
          ) : null}

          {signingUp ? (
            <Input
              label="Your name"
              hint="Required"
              autoComplete="name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              leadingIcon={<MaterialIcon name="person" size={20} />}
              required
            />
          ) : null}

          <Input
            label="Email"
            hint="Required"
            type="email"
            inputMode="email"
            autoComplete="email"
            clearable
            error={fieldErrors.email}
            value={email}
            onChange={(event) => {
              setEmail(event.target.value.replace(/\s/g, ''))
              setFieldErrors((current) => ({ ...current, email: undefined }))
            }}
            leadingIcon={<MaterialIcon name="alternate_email" size={20} />}
            required
          />

          <Input
            label="Password"
            type="password"
            revealable
            minLength={signingUp ? 8 : undefined}
            autoComplete={signingUp ? 'new-password' : 'current-password'}
            placeholder={signingUp ? 'At least 8 characters' : 'Your password'}
            error={fieldErrors.password}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
              setFieldErrors((current) => ({ ...current, password: undefined }))
            }}
            leadingIcon={<MaterialIcon name="lock" size={20} />}
            required
          />

          {confirmationSent ? (
            <div role="status" className="rounded-lg bg-aqua-mist px-3 py-2 text-body-sm text-on-surface">
              <p>Check {email || 'your email'} for a link to confirm your account, then sign in here. It can take a minute, so check spam too.</p>
              <button type="button" disabled={resend !== 'ready'} onClick={() => void handleResend()} className="min-h-11 font-semibold text-sky-800 underline disabled:no-underline disabled:opacity-70">
                {resend === 'sending' ? 'Sending…' : resend === 'sent' ? 'Sent. You can resend in a minute.' : 'Resend the email'}
              </button>
            </div>
          ) : null}

          <a className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline" href="/policies.html" target="_blank" rel="noopener noreferrer">
            Privacy, terms, cookies and refunds (opens in a new tab)
          </a>
          {signingUp && <label className="flex min-h-11 items-center gap-3 text-sm text-on-surface">
            <input type="checkbox" className="size-5 shrink-0 accent-primary" required checked={accepted} onChange={event => setAccepted(event.target.checked)} />
            I agree to the terms and the use of my account details as described in the privacy policy.
          </label>}
          {error ? (
            <p
              role="alert"
              className="rounded bg-error-container px-3 py-2 text-body-sm text-on-error-container"
            >
              {error}
            </p>
          ) : null}

          <Button
            type="submit"
            fullWidth
            className={cn('!text-white', !isParent && '!from-secondary !to-on-secondary-fixed-variant')}
            disabled={loading}
            trailingIcon={<MaterialIcon name="arrow_forward" size={18} />}
          >
            {loading ? 'Please wait…' : signingUp ? 'Create account' : 'Sign in to Deep Goal'}
          </Button>

          {!signingUp ? (
            <Button type="button" variant="ghost" className="self-center" onClick={() => navigate(PASSWORD_RECOVERY_PATH)}>
              Forgot password?
            </Button>
          ) : null}
        </form>
      </Card>

      {!signingUp && SOCIAL_SIGN_IN_READY ? (
        <div className="mt-4 flex flex-col gap-3">
          <div className="flex w-full items-center gap-3 px-4">
            <div className="h-px flex-1 bg-outline-variant/40" />
            <span className="text-center text-label-sm uppercase tracking-wider text-on-surface-variant">Other ways to sign in</span>
            <div className="h-px flex-1 bg-outline-variant/40" />
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm text-on-surface">
            <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={accepted} onChange={event => setAccepted(event.target.checked)} />
            I agree to the terms and the use of my sign-in details under the privacy policy for social sign-in.
          </label>
          <Button
            type="button"
            variant="secondary"
            size="md"
            fullWidth
            className="h-auto border border-outline-variant bg-surface-container-lowest py-2 !text-ocean-navy hover:bg-surface-container-low active:bg-surface-container"
            disabled={!accepted || loading || providerLoading !== null}
            onClick={() => void handleProviderSignIn('google')}
          >
            <span className="inline-flex min-w-0 items-center gap-3">
              <GoogleMark />
              <span className="min-w-0 text-left">
                {providerLoading === 'google' ? 'Opening Google…' : 'Continue with Google'}
              </span>
            </span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="md"
            fullWidth
            className="h-auto border border-outline-variant bg-surface-container-lowest py-2 !text-ocean-navy hover:bg-surface-container-low active:bg-surface-container"
            disabled={!accepted || loading || providerLoading !== null}
            onClick={() => void handleProviderSignIn('facebook')}
          >
            <span className="inline-flex min-w-0 items-center gap-3">
              <FacebookMark />
              <span className="min-w-0 text-left">
                {providerLoading === 'facebook' ? 'Opening Facebook…' : 'Continue with Facebook'}
              </span>
            </span>
          </Button>
        </div>
      ) : null}

      <Card variant="muted" className="mt-4 flex-row flex-wrap items-center gap-x-4 gap-y-2 p-3">
        <div className="min-w-0 flex-1 basis-36">
          <h2 className="text-label-lg text-on-surface">
            {signingUp ? 'Already have an account?' : 'New here?'}
          </h2>
          {!signingUp ? (
            <p className="text-body-sm text-on-surface-variant">
              {isParent ? 'Enroll a student.' : 'Set up your courses.'}
            </p>
          ) : null}
        </div>
        <Button
          type="button"
          variant={signingUp ? 'ghost' : 'primary'}
          size="sm"
          className="h-auto max-w-full shrink-0 bg-primary! text-white! hover:bg-[#133663]!"
          onClick={() => {
            setError(null)
            setAccepted(false)
            setMode(signingUp ? 'sign-in' : 'sign-up')
          }}
        >
          {signingUp ? 'Sign in' : 'Create an account'}
        </Button>
      </Card>
    </div>
    </>
  )
}
