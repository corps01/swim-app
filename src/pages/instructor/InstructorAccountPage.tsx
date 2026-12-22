import { AccountDetails, type AccountPageProps } from '../../components/account/AccountDetails'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { useAuth } from '../../hooks/useAuth'

export function InstructorAccountPage(props: AccountPageProps) {
  const { user } = useAuth()
  return (
    <InstructorShell activeTab="account" onNavigate={props.onNavigate} instructorName={user?.fullName ?? 'Instructor'}>
      <AccountDetails role="instructor" {...props} />
    </InstructorShell>
  )
}
