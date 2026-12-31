import { ClerkProvider } from '@clerk/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { localization } from './localization'
import '@fontsource-variable/archivo/wdth.css'
import './style.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ClerkProvider
      publishableKey={import.meta.env.VITE_CLERK_PUBLISHABLE_KEY}
      localization={localization}
      afterSignOutUrl="/"
      appearance={{
        variables: { colorPrimary: '#111111', colorForeground: '#111111', fontFamily: 'inherit', borderRadius: '4px' },
        elements: { cardBox: { boxShadow: 'none', border: '1px solid #c9c9c9' } },
      }}
    >
      <App />
    </ClerkProvider>
  </StrictMode>,
)
