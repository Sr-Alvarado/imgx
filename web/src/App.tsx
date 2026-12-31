import { Show, SignInButton, UserButton } from '@clerk/react'
import { Account } from './Account'
import { Welcome } from './Welcome'

export const App = () => (
  <>
    <header>
      <a href="/">imgx</a>
      <Show when="signed-out"><SignInButton><button type="button">Entrar</button></SignInButton></Show>
      <Show when="signed-in"><UserButton /></Show>
    </header>
    <Show when="signed-out"><Welcome /></Show>
    <Show when="signed-in"><Account /></Show>
  </>
)
