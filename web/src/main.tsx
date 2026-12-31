import { ClerkProvider } from '@clerk/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { localization } from './localization'
import './style.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ClerkProvider
      publishableKey={import.meta.env.VITE_CLERK_PUBLISHABLE_KEY}
      localization={localization}
      afterSignOutUrl="/"
      appearance={{ variables: { colorPrimary: '#0b3d2e', borderRadius: '8px' } }}
    >
      <App />
    </ClerkProvider>
  </StrictMode>,
)
