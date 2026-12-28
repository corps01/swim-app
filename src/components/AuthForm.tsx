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
import { Button, Input } from './ui'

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

function roleTabClass(selected: boolean) {
  return cn(
    'flex min-h-11 flex-1 items-center justify-center rounded-lg px-3 text-sm font-semibold transition-colors',
    selected ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900',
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

  const showRole = signingUp || SOCIAL_SIGN_IN_READY

  return (
    <div className="auth-enter flex min-w-0 flex-col gap-6 pb-6">
      <header className="flex flex-col items-center gap-4 text-center">
        <BrandMark size="sm" />
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{signingUp ? 'Create your account' : 'Sign in to Deep Goal'}</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm text-slate-600">
            {!signingUp ? (
              waitlist ? 'Sign in to join the instructor’s waitlist and choose opening alerts.'
                : booking ? 'Sign in to request this time. We’ll bring you straight back to it.'
                  : inviteCode ? `Sign in to review course ${inviteCode} before enrolling.`
                    : 'Courses, check-ins and updates in one place.'
            ) : (
              <StableRoleCopy
                isParent={isParent}
                parent={waitlist ? 'Join the instructor’s waitlist and choose opening alerts.'
                  : booking ? 'Request this time. We’ll bring you straight back to it.'
                    : inviteCode ? `Review course ${inviteCode} before enrolling.`
                      : 'Find a course or use your instructor’s code.'}
                instructor="Add a course and share it with families."
              />
            )}
          </p>
        </div>
      </header>

        <form className="flex min-w-0 flex-col gap-4 sm:rounded-2xl sm:border sm:border-border sm:bg-white sm:p-6" onSubmit={handleSubmit} noValidate>
          {showRole ? (
            <div className="flex items-center rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Account type">
              <button type="button" role="tab" aria-selected={isParent} className={roleTabClass(isParent)} onClick={() => setRole('parent')}>
                Parent
              </button>
              <button type="button" role="tab" aria-selected={!isParent} className={roleTabClass(!isParent)} onClick={() => setRole('instructor')}>
                Instructor
              </button>
            </div>
          ) : null}

          {signingUp ? (
            <TestPaymentNotice title="This is a demo">
              Use made-up student names, birth dates, health answers and photos. Payments are tests, and no real money moves.
            </TestPaymentNotice>
          ) : null}

          {signingUp ? (
            <Input
              label="Your name"
              autoComplete="name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              required
            />
          ) : null}

          <Input
            label="Email"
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
            required
          />

          <Input
            label="Password"
            type="password"
            revealable
            minLength={signingUp ? 8 : undefined}
            autoComplete={signingUp ? 'new-password' : 'current-password'}
            placeholder={signingUp ? 'At least 8 characters' : undefined}
            error={fieldErrors.password}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
              setFieldErrors((current) => ({ ...current, password: undefined }))
            }}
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

          {signingUp && <label className="flex min-h-11 items-center gap-3 text-sm text-on-surface">
            <input type="checkbox" className="size-5 shrink-0 accent-primary" required checked={accepted} onChange={event => setAccepted(event.target.checked)} />
            <span>I agree to the <a className="font-semibold text-primary underline" href="/policies.html" target="_blank" rel="noopener noreferrer">terms and privacy policy</a>.</span>
          </label>}
          {error ? (
            <p
              role="alert"
              className="rounded-lg bg-error-container px-3 py-2 text-body-sm text-on-error-container"
            >
              {error}
            </p>
          ) : null}

          <Button
            type="submit"
            fullWidth
            size="md"
            disabled={loading}
          >
            {loading ? 'Please wait…' : signingUp ? 'Create account' : 'Sign in'}
          </Button>

          {!signingUp ? (
            <Button type="button" variant="ghost" className="self-center" onClick={() => navigate(PASSWORD_RECOVERY_PATH)}>
              Forgot password?
            </Button>
          ) : null}
        </form>

      {!signingUp && SOCIAL_SIGN_IN_READY ? (
        <div className="mt-4 flex flex-col gap-3">
          <div className="flex w-full items-center gap-3 px-4">
            <div className="h-px flex-1 bg-outline-variant/40" />
            <span className="text-center text-sm text-slate-600">Or continue with</span>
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

      <footer className="flex flex-col items-center text-center text-sm text-slate-600">
        <p className="flex flex-wrap items-center justify-center gap-x-1.5">
          {signingUp ? 'Already have an account?' : 'New to Deep Goal?'}
          <button
            type="button"
            className="min-h-11 font-semibold text-primary underline underline-offset-4"
            onClick={() => {
              setError(null)
              setAccepted(false)
              setMode(signingUp ? 'sign-in' : 'sign-up')
            }}
          >
            {signingUp ? 'Sign in' : 'Create an account'}
          </button>
        </p>
        <a className="inline-flex min-h-11 items-center text-xs underline-offset-4 hover:underline" href="/policies.html" target="_blank" rel="noopener noreferrer">
          Privacy, terms, cookies and refunds
        </a>
      </footer>
    </div>
  )
}
