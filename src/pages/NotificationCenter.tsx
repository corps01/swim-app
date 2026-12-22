import { InstructorShell } from '../components/navigation/InstructorShell'
import { ParentShell } from '../components/navigation/ParentShell'
import { Inbox } from '../components/notifications/Inbox'
import { useAuth } from '../hooks/useAuth'
import { filters, type Filter } from '../lib/api/inbox'
import { PARENT_ACCOUNT_PATH } from '../lib/appNavigation'

export function NotificationCenter({ navigate, search, back }: {
  navigate: (path: string) => void; search: string; back: () => void
}) {
  const { user, isInstructor } = useAuth()
  if (!user) return null
  const query = new URLSearchParams(search)
  const key = query.get('filter') ?? ''
  const filter = Object.hasOwn(filters, key) ? key as Filter : 'all'
  const number = Number(query.get('page'))
  const page = Number.isSafeInteger(number) && number > 0 ? number : 1
  const props = { screenTitle: 'Notifications', onNavigate: navigate, onBack: back }
  const inbox = <Inbox key={filter + page} userId={user.id} filter={filter} page={page} navigate={navigate} />
  return isInstructor
    ? <InstructorShell activeTab="account" instructorName={user.fullName} {...props}>{inbox}</InstructorShell>
    : <ParentShell activePath={PARENT_ACCOUNT_PATH} {...props}>{inbox}</ParentShell>
}
