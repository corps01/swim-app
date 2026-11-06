import { useState, type FormEvent } from 'react'
import { changePassword, requestPasswordReset } from '../lib/api/auth'
import { useAuth } from '../hooks/useAuth'
import { useAppPath } from '../hooks/useAppPath'
import { INSTRUCTOR_ACCOUNT_PATH, PARENT_ACCOUNT_PATH, PARENT_HOME_PATH, PASSWORD_RECOVERY_PATH } from '../lib/appNavigation'
import { AppLayout } from '../components/layout'
import { RoleFlowLayout } from '../components/layout/RoleFlowLayout'
import { AlertMessage, Button, Input } from '../components/ui'
import { formatAppError } from '../lib/errors'

export function PasswordPage({ recovery }: { recovery: boolean }) {
  const { signedIn, isInstructor } = useAuth()
  const { navigate, goBack } = useAppPath()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setMessage('')
    const normalizedPassword = password.trim()
    if (!recovery && (normalizedPassword.length < 8 || normalizedPassword !== confirm.trim())) { setError('Use at least 8 characters and matching passwords.'); return }
    setBusy(true)
    try {
      if (recovery) await requestPasswordReset(email)
      else await changePassword(normalizedPassword)
      setMessage(recovery ? 'If an account exists for this email, a recovery link has been sent. Open it to choose a new password.' : 'Password updated.')
      setPassword(''); setConfirm('')
    } catch (err) { setError(formatAppError(err)) } finally { setBusy(false) }
  }
  const Layout = signedIn ? RoleFlowLayout : AppLayout
  const backPath = signedIn ? (isInstructor ? INSTRUCTOR_ACCOUNT_PATH : PARENT_ACCOUNT_PATH) : PARENT_HOME_PATH
  return <Layout title={recovery ? 'Recover password' : 'Change password'} onBack={() => goBack(backPath)}>
    {!recovery && !signedIn ? <div><p>Open the recovery link from your email. If it has expired, request a new one.</p><Button onClick={() => navigate(PASSWORD_RECOVERY_PATH)}>Send a new link</Button></div> :
      <form onSubmit={submit} className="flex flex-col gap-4">
        {recovery ? <Input label="Account email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /> : <>
          <Input label="New password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e => setPassword(e.target.value)} />
          <Input label="Confirm new password" type="password" autoComplete="new-password" minLength={8} required value={confirm} onChange={e => setConfirm(e.target.value)} />
        </>}
        {error && <AlertMessage>{error}</AlertMessage>}
        {message && <p role="status">{message}</p>}
        <Button type="submit" disabled={busy}>{busy ? 'Saving…' : recovery ? 'Send recovery link' : 'Update password'}</Button>
      </form>}
  </Layout>
}
