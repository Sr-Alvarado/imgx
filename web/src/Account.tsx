import { APIKeys } from '@clerk/react'
import { CanvaExample, Example } from './Example'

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
    <h2>Tus plantillas de Canva</h2>
    <CanvaExample />
    <p>
      Comparte el diseño con cualquiera que tenga el enlace. Cada <code>{'{{variable}}'}</code> escrita en un texto será un campo.
      Solo tú puedes ver y usar tus plantillas, y se borran con <code>DELETE /v1/templates/mi-diseno</code>.
    </p>
  </main>
)
