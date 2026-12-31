import { APIKeys, ClerkProvider, RedirectToSignIn, Show, SignInButton, useUser, UserButton, Waitlist } from '@clerk/react'
import type { ReactNode } from 'react'
import { localization } from './localization'

const STUDIO_PAGE = '/generar'

const Session = ({ children }: { children: ReactNode }) => (
  <ClerkProvider
    publishableKey={import.meta.env.PUBLIC_CLERK_PUBLISHABLE_KEY}
    localization={localization}
    signInFallbackRedirectUrl={STUDIO_PAGE}
    signUpFallbackRedirectUrl={STUDIO_PAGE}
    afterSignOutUrl="/"
    appearance={{
      variables: { colorPrimary: '#111111', colorForeground: '#111111', fontFamily: 'inherit', borderRadius: '4px' },
      elements: { cardBox: { boxShadow: 'none', border: '1px solid #c9c9c9' } },
    }}
  >
    {children}
  </ClerkProvider>
)

export const Private = ({ children }: { children: ReactNode }) => (
  <Session>
    <Show when="signed-in">{children}</Show>
    <Show when="signed-out"><RedirectToSignIn /></Show>
  </Session>
)

export const PrivateKeys = () => <Private><APIKeys /></Private>
export const AccessForm = () => <Session><Waitlist /></Session>

const SETTINGS_ICON = <svg viewBox="0 0 16 16" fill="currentColor"><path d="M2 3h6v2H2zM12 3h2v2h-2zM9 2h2v4H9zM2 11h2v2H2zM8 11h6v2H8zM5 10h2v4H5z" /></svg>

const WithInstagram = ({ children }: { children: ReactNode }) => useUser().user?.publicMetadata.instagram === true && children

export function Navigation({ page }: { page: string }) {
  const link = (path: string, name: string) => <a href={path} aria-current={page === path ? 'page' : undefined}>{name}</a>
  return (
    <Session>
      <Show when="signed-out"><SignInButton forceRedirectUrl={STUDIO_PAGE}><button type="button" className="quiet">Entrar</button></SignInButton></Show>
      <Show when="signed-in">
        <nav aria-label="Secciones">
          {link(STUDIO_PAGE, 'Generar')}
          <WithInstagram>{link('/publicaciones', 'Publicaciones')}</WithInstagram>
          {link('/api', 'API')}
          <UserButton>
            <UserButton.MenuItems>
              <UserButton.Link label="Configuración" labelIcon={SETTINGS_ICON} href="/configuracion" />
            </UserButton.MenuItems>
          </UserButton>
        </nav>
      </Show>
    </Session>
  )
}
