import { AuthForm } from '../components/AuthForm'
import { AppLayout } from '../components/layout'
import { APP_NAME } from '../lib/brand'
import poolLoop from '../assets/deep-goal-pool-loop.gif'
import poolArtwork from '../assets/deep-goal-pool-clean.webp'
import poolArtworkSmall from '../assets/deep-goal-pool-clean-832.webp'
import brandMark from '../assets/deep-goal-mark-white.svg'
import connectIcon from '../assets/deep-goal-connect.svg'
import organizeIcon from '../assets/deep-goal-organize.svg'
import achieveIcon from '../assets/deep-goal-achieve.svg'

const pillars = [
  { label: 'Connect', icon: connectIcon },
  { label: 'Organize', icon: organizeIcon },
  { label: 'Achieve', icon: achieveIcon },
]

export function LoginRegisterPage() {
  return (
    <AppLayout
      variant="auth"
      authBackdrop={
        <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden bg-primary">
          <picture>
            <source media="(prefers-reduced-motion: no-preference)" srcSet={poolLoop} />
            <img
              src={poolArtworkSmall}
              srcSet={`${poolArtworkSmall} 832w, ${poolArtwork} 1672w`}
              sizes="100vw"
              alt=""
              fetchPriority="high"
              className="absolute inset-x-0 top-0 aspect-video w-full object-cover lg:inset-0 lg:h-full"
            />
          </picture>
          <div className="absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-primary/75 via-primary/50 to-transparent lg:hidden" />
          <div className="auth-pool-brand-shade absolute inset-0 hidden lg:block" />
          <div className="absolute inset-x-0 top-0 aspect-video bg-gradient-to-b from-transparent from-80% to-primary lg:top-auto lg:bottom-0 lg:aspect-auto lg:h-1/3 lg:from-0% lg:to-primary/65" />
          <div className="auth-pool-drift absolute -top-[10rem] -right-[10rem] size-[24rem] rounded-[58%_42%_64%_36%] bg-aqua-mist/25 blur-3xl" />
          <div className="auth-pool-drift absolute -bottom-[13rem] -left-[11rem] size-[29rem] rounded-[39%_61%_34%_66%] bg-secondary/40 blur-3xl" />
        </div>
      }
      authArtwork={
        <section aria-label={APP_NAME} className="flex w-full max-w-md flex-col items-center gap-4 px-1 pt-6 text-center text-on-primary lg:max-w-none lg:items-start lg:gap-7 lg:p-0 lg:text-left">
          <div>
            <div className="flex items-center justify-center gap-2.5 lg:justify-start lg:gap-4">
              <img src={brandMark} alt="" width={72} height={72} className="size-12 shrink-0 lg:size-[4.5rem]" />
              <p className="text-3xl font-extrabold leading-none tracking-tight lg:text-5xl">{APP_NAME}</p>
            </div>
            <p className="mt-2 text-base font-medium leading-snug text-on-primary/90 lg:mt-3 lg:text-lg">Coming together</p>
          </div>
          <ul className="grid w-full max-w-xs grid-cols-3 items-start border-t border-on-primary/35 pt-3 lg:max-w-sm lg:pt-5">
            {pillars.map(({ label, icon }) => (
              <li key={label} className="flex flex-col items-center px-1 text-center text-xs font-semibold drop-shadow-[0_1px_4px_rgb(11_37_69_/_0.95)] lg:text-sm">
                <img src={icon} alt="" width={40} height={40} className="mb-0.5 size-7 lg:mb-1 lg:size-9" />
                <span>{label}</span>
              </li>
            ))}
          </ul>
        </section>
      }
    >
      <AuthForm />
    </AppLayout>
  )
}
