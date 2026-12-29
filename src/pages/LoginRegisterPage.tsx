import { AuthForm } from '../components/AuthForm'
import { AppLayout } from '../components/layout'
import poolArtwork from '../assets/deep-goal-pool.webp'
import poolArtworkSmall from '../assets/deep-goal-pool-960.webp'

export function LoginRegisterPage() {
  return (
    <AppLayout variant="auth" authArtwork={
      <div className="relative isolate w-full max-w-xl self-center overflow-hidden rounded-2xl bg-primary lg:max-w-none lg:rounded-3xl lg:p-3">
        <div aria-hidden="true"
          className="absolute -inset-12 -z-10 hidden bg-cover bg-center opacity-60 blur-3xl lg:block"
          style={{ backgroundImage: `url(${poolArtworkSmall})` }} />
        <img
          src={poolArtworkSmall}
          srcSet={`${poolArtworkSmall} 960w, ${poolArtwork} 1920w`}
          sizes="(min-width: 1024px) 58vw, (min-width: 616px) 576px, calc(100vw - 40px)"
          width={1920}
          height={1080}
          alt="Deep Goal. Coming together. Connect, organize, achieve."
          fetchPriority="high"
          className="block h-auto w-full lg:rounded-xl"
        />
      </div>
    }>
      <AuthForm />
    </AppLayout>
  )
}
