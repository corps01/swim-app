import { AccountDetails, type AccountPageProps } from '../../components/account/AccountDetails'
import { ParentShell } from '../../components/navigation/ParentShell'
import { PARENT_ACCOUNT_PATH } from '../../lib/appNavigation'

export function ParentAccountPage(props: AccountPageProps) {
  return (
    <ParentShell contentHasPadding activePath={PARENT_ACCOUNT_PATH} onNavigate={props.onNavigate}>
      <AccountDetails role="parent" {...props} />
    </ParentShell>
  )
}
