import { INSTRUCTOR_BRANDING_PATH, PASSWORD_RECOVERY_PATH } from '../lib/appNavigation'
import { useAppPath } from '../hooks/useAppPath'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useAuth } from '../hooks/useAuth'
import { cn } from '../lib/cn'
import type { UserRole } from '../types/database'
import { BrandMark } from './layout'
import { Badge, Button, Card, Input, MaterialIcon } from './ui'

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

export function AuthForm() {
  const { navigate } = useAppPath()
  const { signIn, signUp } = useAuth()
  const [mode, setMode] = useState<AuthMode>(() => new URLSearchParams(window.location.search).get('auth') === 'sign-up' ? 'sign-up' : 'sign-in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [role, setRole] = useState<UserRole>('parent')
  const [error, setError] = useState<string | null>(null)
  const [confirmationSent, setConfirmationSent] = useState(false)
  const [loading, setLoading] = useState(false)

  const isParent = role === 'parent'
  const signingUp = mode === 'sign-up'

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setConfirmationSent(false)
    setLoading(true)

    const emailClean = email.replace(/\s/g, '').trim()
    const passwordClean = password
    const nameClean = fullName.trim().replace(/\s+/g, ' ')

    setEmail(emailClean)
    setPassword(passwordClean)
    if (signingUp) setFullName(nameClean)

    try {
      if (signingUp && !nameClean) throw new Error('Your name is required.')
      if (signingUp) {
        const result = await signUp(nameClean, emailClean, passwordClean, role)
        if (result.needsEmailConfirmation) {
          if (role === 'instructor') window.localStorage.setItem(INSTRUCTOR_BRANDING_ONBOARDING_KEY, '1')
          setConfirmationSent(true)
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
        <Badge tone="primary" size="md" pulse className="mb-2 uppercase">Deep Goal</Badge>
        <h1 className="text-headline-lg-mobile tracking-tight text-on-surface">Deep Goal</h1>
        <p className="mt-0.5 max-w-xs text-body-md text-on-surface-variant">
          <StableRoleCopy
            isParent={isParent}
            parent={signingUp
              ? 'Create your account, then add an instructor invite.'
              : 'Sign in to manage pre-session forms.'}
            instructor={signingUp
              ? 'Create your instructor account, then add a class and share its code with parents.'
              : 'Sign in to see the families linked to your classes.'}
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
          'transition-colors',
          !isParent && 'bg-secondary-container',
        )}
      >
        <form className="flex min-w-0 flex-col gap-3" onSubmit={handleSubmit}>
          <div className="flex items-center justify-between pb-1">
            <div className="flex items-center gap-2">
              <span
                className={cn('size-2.5 rounded-full', isParent ? 'bg-primary' : 'bg-secondary')}
                aria-hidden
              />
              <span className="text-label-md text-on-surface-variant">
                {isParent ? 'Family access' : 'Instructor access'}
              </span>
            </div>
            <Badge tone="neutral">
              {signingUp ? 'New account' : 'Sign in'}
            </Badge>
          </div>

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
            value={email}
            onChange={(event) => setEmail(event.target.value.replace(/\s/g, ''))}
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
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            leadingIcon={<MaterialIcon name="lock" size={20} />}
            required
          />

          {confirmationSent ? (
            <p
              role="status"
              className="rounded bg-primary-container px-3 py-2 text-body-sm text-on-primary-container"
            >
              Check your email to confirm your account, then sign in as{' '}
              {isParent ? 'a parent' : 'an instructor'}.
            </p>
          ) : null}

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
            className={cn('mt-2', !isParent && '!from-secondary !to-on-secondary-fixed-variant')}
            disabled={loading}
            trailingIcon={<MaterialIcon name="arrow_forward" size={18} />}
          >
            {loading ? 'Please wait…' : signingUp ? 'Create account' : 'Sign in to Deep Goal'}
          </Button>
        </form>
        {!signingUp && <Button type="button" variant="ghost" onClick={() => navigate(PASSWORD_RECOVERY_PATH)}>Forgot password?</Button>}
      </Card>

      {!signingUp ? (
        <div className="mt-2 flex flex-col items-center gap-2">
          <div className="flex w-full items-center gap-3 px-4">
            <div className="h-px flex-1 bg-outline-variant/40" />
            <span className="text-label-sm uppercase tracking-wider text-outline">Fast poolside login</span>
            <div className="h-px flex-1 bg-outline-variant/40" />
          </div>
          <Button
            type="button"
            variant="secondary"
            size="md"
            fullWidth
            leadingIcon={<MaterialIcon name="fingerprint" filled size={22} className="text-primary" />}
          >
            Or tap Face ID / Touch ID
          </Button>
        </div>
      ) : null}

      <Card variant="muted" className="mt-3 flex-row items-start gap-2.5">
        <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary-container text-on-secondary-container">
          <MaterialIcon name="pool" size={18} />
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-label-md text-on-surface">
            {signingUp ? 'Already have an account?' : 'New here?'}
          </span>
          <p className="text-body-sm text-on-surface-variant">
            <StableRoleCopy
              isParent={isParent}
              parent={<>
                {signingUp
                  ? 'Sign in with the email you already confirmed.'
                  : 'Create a parent account to enroll a student.'}{' '}
            <button
              type="button"
              className="text-label-sm text-primary underline"
              onClick={() => {
                setError(null)
                setMode(signingUp ? 'sign-in' : 'sign-up')
              }}
            >
              {signingUp ? 'Sign in' : 'Create account'}
            </button>
              </>}
              instructor={<>
                {signingUp
                  ? 'Sign in with the email you already confirmed.'
                  : 'Create an instructor account, add a course, and share your course code with parents.'}{' '}
            <button
              type="button"
              className="text-label-sm text-primary underline"
              onClick={() => {
                setError(null)
                setMode(signingUp ? 'sign-in' : 'sign-up')
              }}
            >
              {signingUp ? 'Sign in' : 'Create account'}
            </button>
              </>}
            />
          </p>
        </div>
      </Card>
    </div>
    </>
  )
}
