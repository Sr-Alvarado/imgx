import './schedule.css'
import type { DrawnPoster } from './usePosters'

const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves']

export function Schedule({ posters }: { posters: DrawnPoster[] }) {
  return (
    <section className="schedule-demo">
      <div>
        <h2>Publica en Instagram</h2>
        <p>Cada fila es un post. Sale ahora o el día que elijas, con su descripción y su primer comentario.</p>
        <small>Con permiso aparte y tu propia cuenta de Zernio.</small>
      </div>
      <ol>
        {posters.map(({ cells, image }, index) => (
          <li key={index}>
            <img src={image} width="1080" height="1350" loading="lazy" alt="" />
            <div>
              <b>{DAYS[index]}, 10:00</b>
              <span>{cells.taller}, {cells.fecha}. {cells.lugar}.</span>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
