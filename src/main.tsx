import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { CladdProvider } from '@cladd-ui/react'
import './index.css'
import App from './App.tsx'
import { AppSplash } from './components/layout/AppSplash'
import { ProgressQueueEngine } from './components/instructor/ProgressQueueEngine'
import { NativeNotificationEngine } from './components/notifications/NativeNotificationEngine'
import { AuthProvider } from './contexts/AuthProvider'
import { BrandingProvider } from './contexts/BrandingProvider'
import { enableTapFeedback } from './lib/motion'

enableTapFeedback()

// Icons stay hidden without their font: offline, their names would show as clipped text.
function markFontsReady() {
  if ([...document.fonts].some(font => font.family.includes('Material Symbols') && font.status === 'loaded')) document.documentElement.classList.add('fonts-ready')
}

if (typeof document !== 'undefined') {
  void document.fonts.ready.then(markFontsReady)
  document.fonts.addEventListener('loadingdone', markFontsReady)
  // A stylesheet that failed offline is not requested again by the browser.
  window.addEventListener('online', () => {
    if (!document.documentElement.classList.contains('fonts-ready')) document.querySelectorAll<HTMLLinkElement>('link[rel=stylesheet][href*="fonts.googleapis"]').forEach(link => link.replaceWith(link.cloneNode()))
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CladdProvider theme="light">
      <AuthProvider>
        <BrandingProvider>
          <NativeNotificationEngine />
          <ProgressQueueEngine />
          <App />
          <AppSplash />
        </BrandingProvider>
      </AuthProvider>
    </CladdProvider>
  </StrictMode>,
)
