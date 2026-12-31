import { useState } from 'react'
import { DiscardChangesPrompt } from '../../components/instructor/DiscardChangesPrompt'
import { useUnsavedWarning } from '../../components/instructor/useUnsavedWarning'
import { keepWording } from '../../components/messages/keptWording'
import { AnnouncementComposer } from '../../components/messages/AnnouncementComposer'
import { MessageHistory } from '../../components/messages/MessageHistory'
import { ReminderSettings } from '../../components/messages/ReminderSettings'
import { TemplateEditor } from '../../components/messages/TemplateEditor'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { WorkspaceTabs } from '../../components/ui/WorkspaceTabs'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { INSTRUCTOR_HOME_PATH, instructorMessagesPath, matchInstructorMessagesPath, type MessagesTab } from '../../lib/appNavigation'

const titles: Record<MessagesTab, string> = { history: 'Messages', new: 'New message', templates: 'Message wording', reminders: 'Reminders' }
const tabs: { id: MessagesTab; label: string; icon: string }[] = [
  { id: 'history', label: 'History', icon: 'history' }, { id: 'new', label: 'New', icon: 'edit' },
  { id: 'templates', label: 'Wording', icon: 'text_fields' }, { id: 'reminders', label: 'Reminders', icon: 'notifications_active' },
]

export default function InstructorMessagesPage() {
  const { user } = useAuth()
  const { pathname, navigate, goBack } = useAppPath()
  const tab = matchInstructorMessagesPath(pathname) ?? 'history'
  const [dirty, setDirty] = useState(false), [leave, setLeave] = useState<{ proceed: () => void }>()
  useUnsavedWarning(dirty)
  const guard = (proceed: () => void) => { if (dirty) setLeave({ proceed }); else proceed() }
  const go = (path: string) => guard(() => navigate(path))
  return <InstructorShell activeTab="account" instructorName={user?.fullName ?? 'Instructor'} onNavigate={navigate} confirmNavigation={guard}
    screenTitle={titles[tab]} onBack={() => guard(() => goBack(INSTRUCTOR_HOME_PATH))} wideContent>
    <div className="mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-5 px-margin-screen pb-10 pt-5">
      <WorkspaceTabs id="messages-tab" label="Messages" items={tabs} active={tab} className="grid-cols-[repeat(4,auto)] sm:grid-cols-4" onSelect={next => { if (next !== tab) go(instructorMessagesPath(next)) }} />
      {leave && <DiscardChangesPrompt description="Your wording has not been saved." onKeep={() => setLeave(undefined)} onDiscard={() => { setLeave(undefined); setDirty(false); keepWording(); leave.proceed() }} />}
      <section id="messages-tab-panel" role="tabpanel" aria-labelledby={`messages-tab-${tab}`} className="min-w-0">
        {tab === 'history' && <MessageHistory onNavigate={go} />}
        {tab === 'new' && <AnnouncementComposer onNavigate={go} onDirty={setDirty} />}
        {tab === 'templates' && <TemplateEditor guard={guard} onDirty={setDirty} />}
        {tab === 'reminders' && <ReminderSettings onNavigate={go} />}
      </section>
    </div>
  </InstructorShell>
}
