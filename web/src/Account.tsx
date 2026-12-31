import { APIKeys } from '@clerk/react'
import { Example } from './Example'

export const Account = () => (
  <main className="account">
    <h1>Tus claves</h1>
    <APIKeys />
    <h2>Tu primera imagen</h2>
    <Example />
    <p>
      <code>GET /v1/templates</code> lista las plantillas y <code>GET /v1/templates/quote-card</code> muestra sus campos.
      Añade <code>?format=pdf</code> para cambiar el formato.
    </p>
  </main>
)
