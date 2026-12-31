import { Waitlist } from '@clerk/react'
import { Example } from '../Example'
import { Demo } from './Demo'

export const Home = () => (
  <main className="home">
    <div className="opening">
      <h1>Cientos de imágenes desde una tabla</h1>
      <div>
        <p>Haces el diseño una vez. imgx crea una imagen con los datos de cada fila.</p>
        <a className="button" href="#acceso">Pedir acceso</a>
      </div>
    </div>
    <Demo />

    <section className="design">
      <img src="/carteles/plantilla.svg" width="1080" height="1350" loading="lazy" alt="El mismo cartel sin datos: en lugar de los textos se lee {{taller}}, {{fecha}} y {{lugar}}" />
      <div>
        <h2>Trae tu diseño de Canva</h2>
        <p>Escribe <code>{'{{taller}}'}</code> donde el texto cambia y pega el enlace del diseño. Cada nombre entre llaves será una columna de tu tabla.</p>
        <p>Después cargas un CSV o pegas las celdas de Excel o Google Sheets.</p>
      </div>
    </section>

    <section className="device">
      <h2>Se dibujan en tu equipo</h2>
      <div>
        <p>La web crea las imágenes con tu navegador y no las guarda en ningún servidor.</p>
        <p>Las descargas juntas en un ZIP, en PNG, JPG, WebP, SVG o PDF.</p>
      </div>
    </section>

    <section className="api">
      <div>
        <h2>También desde tu código</h2>
        <p>Envías los datos a la API y te responde con la imagen.</p>
        <Example />
      </div>
      <img src="/ejemplo.webp" width="900" height="900" loading="lazy" alt="Imagen que devuelve esa petición: la frase sobre un fondo azul" />
    </section>

    <section className="access" id="acceso">
      <h2>Pide acceso con tu correo</h2>
      <Waitlist />
    </section>
  </main>
)
