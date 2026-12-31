import { Waitlist } from '@clerk/react'
import { Example } from './Example'

export const Welcome = () => (
  <main className="welcome">
    <section>
      <h1>Envías texto. Recibes una imagen.</h1>
      <p>Elige una plantilla, manda tus datos a la API y guarda el PNG, JPG, WebP, SVG o PDF que te devuelve.</p>
    </section>
    <aside><Waitlist /></aside>
    <section>
      <Example />
      <img src="/ejemplo.webp" width="900" height="900" alt="Imagen generada con esa petición: la frase en blanco sobre un degradado verde" />
    </section>
  </main>
)
