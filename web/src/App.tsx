import { Show, SignInButton, UserButton } from '@clerk/react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Account } from './Account'
import { Home } from './home/Home'

const Studio = lazy(async () => ({ default: (await import('./studio/Studio')).Studio }))
const API_PAGE = '#api'

function Pages({ page }: { page: string }) {
  return (
    <>
      <div hidden={page === API_PAGE}><Suspense fallback={<main><p role="status">Cargando…</p></main>}><Studio /></Suspense></div>
      {page === API_PAGE && <Account />}
    </>
  )
}

export function App() {
  const [page, setPage] = useState(location.hash)
  useEffect(() => {
    const update = () => setPage(location.hash)
    addEventListener('hashchange', update)
    return () => removeEventListener('hashchange', update)
  }, [])

  return (
    <>
      <header>
        <a href="#">imgx</a>
        <Show when="signed-out"><SignInButton><button type="button" className="quiet">Entrar</button></SignInButton></Show>
        <Show when="signed-in">
          <nav aria-label="Secciones">
            <a href="#" aria-current={page !== API_PAGE ? 'page' : undefined}>Generar</a>
            <a href={API_PAGE} aria-current={page === API_PAGE ? 'page' : undefined}>API</a>
            <UserButton />
          </nav>
        </Show>
      </header>
      <Show when="signed-out"><Home /></Show>
      <Show when="signed-in"><Pages page={page} /></Show>
    </>
  )
}
