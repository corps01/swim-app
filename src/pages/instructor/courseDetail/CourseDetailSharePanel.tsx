import { QRCodeSVG } from 'qrcode.react'
import { MaterialIcon, SectionCard } from '../../../components/ui'
import { formatCourseCodeDisplay, inviteLinkForCourse } from '../../../lib/instructorInvite'

interface CourseDetailSharePanelProps {
  courseCode: string
  onToast: (message: string) => void
}

export function CourseDetailSharePanel({ courseCode, onToast }: CourseDetailSharePanelProps) {
  const inviteLink = inviteLinkForCourse(courseCode)

  async function copy(text: string, message: string) {
    try {
      await navigator.clipboard.writeText(text)
      onToast(message)
    } catch {
      onToast('Could not copy. Select the text and copy it manually.')
    }
  }

  return (
    <SectionCard title="Invite parents" icon="qr_code_2" description="Parents scan, open the link, or enter the code.">
      <div className="flex flex-col items-center gap-4">
        <div className="rounded-xl border border-slate-100 bg-white p-4 shadow-sm">
          <QRCodeSVG value={inviteLink} size={184} level="M" marginSize={0} aria-label="Course invite QR code" />
        </div>

        <div className="w-full">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Join code</p>
          <div className="mt-1 flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3">
            <span className="font-mono text-xl font-bold tracking-[0.2em] text-slate-900">
              {formatCourseCodeDisplay(courseCode)}
            </span>
            <button
              type="button"
              onClick={() => void copy(courseCode, 'Join code copied.')}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-cyan-800 hover:bg-slate-50"
            >
              <MaterialIcon name="content_copy" size={16} />
              Copy code
            </button>
          </div>
        </div>

        <div className="w-full">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Invite link</p>
          <div className="mt-1 flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3">
            <span className="min-w-0 flex-1 truncate text-sm text-slate-700" title={inviteLink}>
              {inviteLink}
            </span>
            <button
              type="button"
              onClick={() => void copy(inviteLink, 'Invite link copied.')}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-cyan-700 px-3 text-sm font-semibold text-white hover:bg-cyan-800"
            >
              <MaterialIcon name="link" size={16} />
              Copy link
            </button>
          </div>
        </div>
      </div>
    </SectionCard>
  )
}
