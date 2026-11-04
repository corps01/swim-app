export type ClassDetailTab = 'roster' | 'schedule' | 'forms' | 'share'

export const CLASS_DETAIL_TABS: { id: ClassDetailTab; label: string; icon: string }[] = [
  { id: 'roster', label: 'Roster', icon: 'groups' },
  { id: 'schedule', label: 'Schedule', icon: 'schedule' },
  { id: 'forms', label: 'Forms', icon: 'health_and_safety' },
  { id: 'share', label: 'Share', icon: 'qr_code_2' },
]
