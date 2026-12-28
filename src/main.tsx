import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { CladdProvider } from '@cladd-ui/react'
import './index.css'
import App from './App.tsx'
import { AppSplash } from './components/layout/AppSplash'
import { NativeNotificationEngine } from './components/notifications/NativeNotificationEngine'
import { AuthProvider } from './contexts/AuthProvider'
import { BrandingProvider } from './contexts/BrandingProvider'
import { enableTapFeedback } from './lib/motion'

enableTapFeedback()

function markFontsReady() {
  document.documentElement.classList.add('fonts-ready')
}

if (typeof document !== 'undefined') {
  if (document.fonts?.status === 'loaded') {
    markFontsReady()
  } else {
    void document.fonts?.ready.then(markFontsReady)
    window.setTimeout(markFontsReady, 4_000)
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CladdProvider theme="light">
      <AuthProvider>
        <BrandingProvider>
          <NativeNotificationEngine />
          <App />
          <AppSplash />
        </BrandingProvider>
      </AuthProvider>
    </CladdProvider>
  </StrictMode>,
)
