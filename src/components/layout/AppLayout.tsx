import { APP_NAME } from '../../lib/brand'
import type { ReactNode } from 'react'
import { Navbar } from './Navbar'

export interface AppLayoutProps {
  children: ReactNode
  title?: string
  subtitle?: string
  onBack?: () => void
  backLabel?: string
  wide?: boolean
  onSignOut?: () => void
  variant?: 'auth' | 'flow'
  authArtwork?: ReactNode
}

export function AppLayout({
  children,
  title = APP_NAME,
  subtitle,
  onBack,
  backLabel,
  wide = false,
  onSignOut,
  variant = 'flow',
  authArtwork,
}: AppLayoutProps) {
  const content = (
    <div
      className={
        variant === 'auth'
          ? 'relative mx-auto my-auto w-full max-w-md py-5 lg:py-8'
          : `mx-auto w-full py-6 ${wide ? 'max-w-4xl' : 'max-w-md'}`
      }
    >
      <div className="relative">{children}</div>
    </div>
  )

  if (variant === 'auth') {
    return (
      <main className="min-h-svh bg-surface px-margin-screen pt-safe pb-safe text-on-surface">
        <div className="mx-auto flex min-h-[calc(100svh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] max-w-[100rem] flex-col gap-2 py-4 lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(23rem,1fr)] lg:gap-10 lg:py-5">
          {authArtwork}
          {content}
        </div>
      </main>
    )
  }

  return (
    <div className="flex min-h-svh flex-col bg-surface text-on-surface">
      <Navbar
        title={title}
        subtitle={subtitle}
        onBack={onBack}
        backLabel={backLabel}
        wide={wide}
        onSignOut={onSignOut}
      />
      <main className="flex-1 px-margin-screen pb-safe">{content}</main>
    </div>
  )
}
