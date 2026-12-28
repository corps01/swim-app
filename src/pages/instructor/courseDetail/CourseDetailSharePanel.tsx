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
    <SectionCard title="Invite parents" icon="qr_code_2" description="Parents scan, open the link, or enter the code." className="mx-auto w-full max-w-3xl p-4 sm:p-5">
      <div className="grid items-center gap-4 sm:grid-cols-[152px_minmax(0,1fr)] sm:gap-6">
        <div className="mx-auto rounded-xl border border-slate-100 bg-white p-2.5 shadow-sm">
          <QRCodeSVG value={inviteLink} size={144} level="M" marginSize={0} aria-label="Course invite QR code" />
        </div>

        <div className="flex min-w-0 flex-col gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Join code</p>
          <div className="mt-1 flex min-h-11 items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2">
            <span className="font-mono text-lg font-bold tracking-[0.16em] text-slate-900 sm:text-xl">
              {formatCourseCodeDisplay(courseCode)}
            </span>
            <button
              type="button"
              onClick={() => void copy(courseCode, 'Join code copied.')}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-sky-800 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-800"
            >
              <MaterialIcon name="content_copy" size={16} />
              Copy code
            </button>
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Invite link</p>
          <div className="mt-1 flex flex-col items-stretch gap-2 rounded-lg bg-slate-50 px-3 py-2 sm:flex-row sm:items-center">
            <span className="min-w-0 flex-1 truncate text-sm text-slate-700" title={inviteLink}>
              {inviteLink}
            </span>
            <button
              type="button"
              onClick={() => void copy(inviteLink, 'Invite link copied.')}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-white hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-800 focus-visible:ring-offset-2"
            >
              <MaterialIcon name="link" size={16} />
              Copy link
            </button>
          </div>
        </div>
        </div>
      </div>
    </SectionCard>
  )
}
