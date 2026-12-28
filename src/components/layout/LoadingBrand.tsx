import { APP_NAME } from '../../lib/brand'
import { useEffect, useState } from 'react'
import brandLogo from '../../assets/brand-logo.png'
import { useBranding } from '../../contexts/BrandingContext'

const loadingMessages = [
  'Starting app…',
  'Syncing your workspace…',
  'Getting everything ready…',
]

const loadingSteps = ['Workspace', 'Courses', 'Payments']

export function LoadingBrand({ label = 'Loading page', inline = false }: { label?: string; inline?: boolean }) {
  const { branding } = useBranding()
  const [activeStep, setActiveStep] = useState(0)

  useEffect(() => {
    if (inline) return
    const timer = window.setInterval(() => setActiveStep((step) => (step + 1) % loadingMessages.length), 2400)
    return () => window.clearInterval(timer)
  }, [inline])

  if (inline) {
    return (
      <div className="logo-loader logo-loader--inline" role="status" aria-label={label}>
        <img className="logo-loader-mark" src={branding.logoUrl || brandLogo} alt="" width="80" height="80" />
        <span>{label}</span>
      </div>
    )
  }

  const status = activeStep === 0 && label !== 'Loading page' ? label : loadingMessages[activeStep]

  return (
    <main className="loading-brand" aria-busy="true">
      <div className="loading-brand__ambience" aria-hidden="true">
        <span className="loading-brand__blob loading-brand__blob--blue" />
        <span className="loading-brand__blob loading-brand__blob--amber" />
        <span className="loading-brand__blob loading-brand__blob--teal" />
        <span className="loading-brand__blob loading-brand__blob--mist" />
      </div>

      <section className="loading-brand__content">
        <div className="loading-brand__emblem" aria-hidden="true">
          <span className="loading-brand__halo loading-brand__halo--blue" />
          <span className="loading-brand__halo loading-brand__halo--amber" />
          <div className="loading-brand__logo-card">
            <img src={branding.logoUrl || brandLogo} alt="" className="loading-brand__logo" />
          </div>
        </div>

        <div className="loading-brand__heading">
          <h1>{branding.businessName || APP_NAME}</h1>
          <p role="status" aria-live="polite" key={status}>{status}</p>
        </div>

        <div className="loading-brand__progress-group">
          <div className="loading-brand__track" role="progressbar" aria-label="Loading application">
            <span />
          </div>
          <div className="loading-brand__steps" aria-hidden="true">
            {loadingSteps.map((step, index) => (
              <span className={index === activeStep ? 'is-active' : ''} key={step}>
                <i />{step}
              </span>
            ))}
          </div>
        </div>
      </section>
    </main>
  )
}
