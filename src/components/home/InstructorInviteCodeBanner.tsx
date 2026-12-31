import { useStudentWords } from '../../contexts/useStudentWords'
import { useState, type FormEvent } from 'react'
import { normalizeCourseCodeInput } from '../../lib/courseCode'
import { CourseContextBanner } from './CourseContextBanner'
import { Button, MaterialIcon } from '../ui'

interface InstructorInviteCodeBannerProps {
  value: string
  onChange: (value: string) => void
  onJoin: () => void
  className?: string
}

export function InstructorInviteCodeBanner({
  value,
  onChange,
  onJoin,
  className,
}: InstructorInviteCodeBannerProps) {
  const words = useStudentWords()
  const [feedback, setFeedback] = useState<string | null>(null)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmed = normalizeCourseCodeInput(value)
    if (!trimmed) {
      setFeedback(null)
      return
    }
    onChange(trimmed)
    setFeedback('Code saved — finish enrolling on the next screen.')
    onJoin()
  }

  return (
    <section className={className}>
      <CourseContextBanner
        accent="primary"
        pill="Join a course"
        title="Have a course code?"
        subtitle={`Use the six-character code from your instructor to enroll your ${words.one}.`}
        driftWaves
      >
        <form className="flex flex-col gap-2 sm:flex-row" onSubmit={handleSubmit}>
          <div className="relative flex-1">
            <input
              type="text"
              value={value}
              onChange={(event) => {
                setFeedback(null)
                onChange(event.target.value)
              }}
              onBlur={(event) => {
                onChange(normalizeCourseCodeInput(event.target.value))
              }}
              aria-label="Course code"
              placeholder="Enter your course code"
              autoComplete="off"
              spellCheck={false}
              className="h-12 w-full rounded-lg border border-outline-variant/30 bg-surface-container-low py-0 pl-10 pr-3 text-label-md text-on-surface uppercase tracking-wider shadow-sm outline-none transition-all placeholder:normal-case placeholder:tracking-normal placeholder:text-outline-variant"
            />
            <MaterialIcon
              name="qr_code_scanner"
              size={20}
              className="pointer-events-none absolute left-3 top-3 text-primary"
            />
          </div>
          <Button
            type="submit"
            size="md"
            className="h-12 shrink-0 rounded-lg px-6 shadow-sm"
          >
            Join course
            <MaterialIcon name="arrow_forward" size={18} />
          </Button>
        </form>

        {feedback ? (
          <p className="mt-2 flex items-center gap-1.5 text-label-sm text-secondary" role="status">
            <MaterialIcon name="check_circle" size={16} className="text-secondary" filled />
            {feedback}
          </p>
        ) : null}
      </CourseContextBanner>
    </section>
  )
}
