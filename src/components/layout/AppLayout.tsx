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
  authBackdrop?: ReactNode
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
  authBackdrop,
}: AppLayoutProps) {
  const content = (
    <div
      className={
        variant === 'auth'
          ? 'mx-auto w-full max-w-md rounded-2xl border border-white/80 bg-white/95 p-5 shadow-xl shadow-primary/15 backdrop-blur-md sm:p-8'
          : `mx-auto w-full py-6 ${wide ? 'max-w-4xl' : 'max-w-md'}`
      }
    >
      <div className="relative">{children}</div>
    </div>
  )

  if (variant === 'auth') {
    return (
      <main className="relative isolate min-h-svh bg-surface pt-safe pb-safe text-on-surface">
        {authBackdrop}
        <div className="mx-auto flex min-h-[calc(100svh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] max-w-[86rem] flex-col items-center gap-4 px-margin-screen pb-5 sm:gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(23rem,27rem)] lg:gap-12 lg:px-10 lg:py-12 xl:gap-16">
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
