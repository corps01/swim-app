import { useStudentWords } from '../../contexts/useStudentWords'
import { useRef, useState, type FormEvent } from 'react'
import { AlertMessage, Button, Input, MaterialIcon } from '../../components/ui'
import { RoleFlowLayout } from '../../components/layout/RoleFlowLayout'
import { useAuth } from '../../hooks/useAuth'
import { createChildForParent, updateChildForParent, updateChildPhoto } from '../../lib/api/children'
import { ProfilePhotoEditor } from '../../components/account/ProfilePhotoEditor'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import { normalizeDateOnlyString } from '../../lib/dateOnly'

const NOTES_MAX = 300

interface CreateSwimmerPageProps {
  onBack: () => void
  onCreated: (childId: string) => void
  onSignOut: () => void
}

export function CreateSwimmerPage({ onBack, onCreated, onSignOut }: CreateSwimmerPageProps) {
  const words = useStudentWords()
  const { user } = useAuth()
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const createdId = useRef<string | null>(null)
  const [forSelf, setForSelf] = useState(false)
  const [photoFile, setPhotoFile] = useState<File | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (!user?.id) {
      setError(`Sign in again to add ${words.many}.`)
      return
    }
    setSaving(true)
    try {
      const profile = {
        firstName,
        lastName,
        dateOfBirth: normalizeDateOnlyString(dateOfBirth),
        notes: notes.slice(0, NOTES_MAX),
      }
      // A failed photo upload must not add the same student twice on retry.
      if (createdId.current) await updateChildForParent(createdId.current, profile)
      else createdId.current = await createChildForParent(profile)
      const childId = createdId.current
      if (photoFile) await updateChildPhoto(childId, photoFile)
      onCreated(childId)
    } catch (reason) {
      setError(formatAppError(reason))
    } finally {
      setSaving(false)
    }
  }

  function chooseSelf(self: boolean) {
    setForSelf(self)
    const [first = '', ...rest] = (user?.fullName ?? '').trim().split(/\s+/)
    const last = rest.join(' ')
    if (self) {
      setFirstName(first)
      setLastName(last)
    } else if (firstName === first && lastName === last) {
      setFirstName('')
      setLastName('')
    }
  }

  const displayName = `${firstName.trim()} ${lastName.trim()}`.trim()

  return (
    <RoleFlowLayout
      title={`Add ${words.one}`}
            onBack={onBack}
      onSignOut={onSignOut}
      wide
    >
      <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-6 pb-8">
        <section className="flat-section flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{words.One} details</h2>
          </div>
          <ProfilePhotoEditor name={displayName || words.One} size="lg" onChange={setPhotoFile} />
          <div role="group" aria-label={`Who is the ${words.one}?`} className="grid grid-cols-2 gap-1 rounded-xl bg-surface-container-low p-1">
            {[false, true].map(self => (
              <button key={String(self)} type="button" aria-pressed={forSelf === self} onClick={() => chooseSelf(self)}
                className={`min-h-11 rounded-lg px-2 text-sm font-semibold ${forSelf === self ? 'bg-white text-sky-800 shadow-sm' : 'text-on-surface-variant'}`}>
                {self ? 'Me' : 'Family member'}
              </button>
            ))}
          </div>
          <Input
            label="First name"
            autoComplete="given-name"
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            required
          />
          <Input
            label="Last name"
            autoComplete="family-name"
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
            required
          />
          <Input
            label="Date of birth"
            type="date"
            value={dateOfBirth}
            onChange={(event) => setDateOfBirth(normalizeDateOnlyString(event.target.value))}
            required
          />
        </section>

        <section className="flat-section flex flex-col gap-3">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <MaterialIcon name="health_and_safety" size={20} className="text-amber-600" />
            Health notes
            <span className="text-sm font-normal text-slate-500">Optional</span>
          </h2>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-slate-700">Medical, allergy, or equipment notes</span>
            <textarea
              rows={4}
              maxLength={NOTES_MAX}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Anything the instructor should know to teach safely."
              className="w-full resize-y rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900 outline-none focus:border-sky-800"
            />
            <span className="self-end text-xs text-slate-500">{notes.length}/{NOTES_MAX}</span>
          </label>
        </section>

        {error ? <AlertMessage>{parentErrorMessage(error)}</AlertMessage> : null}
        <Button type="submit" className="h-12 rounded-lg" disabled={saving}>
          <MaterialIcon name="person_add" size={18} />
          {saving ? 'Saving…' : `Add ${words.one}`}
        </Button>
      </form>
    </RoleFlowLayout>
  )
}
