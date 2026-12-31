import { useRef, useState, type ReactNode } from 'react'
import './demo.css'
import { Schedule } from './Schedule'
import { usePosters } from './usePosters'

const COLUMNS = ['taller', 'fecha', 'lugar', 'color'] as const

const EXAMPLES = [
  { taller: 'Cerámica desde cero', fecha: '4 de marzo', lugar: 'Sala 2', color: '#f2542d' },
  { taller: 'Foto nocturna', fecha: '11 de marzo', lugar: 'Azotea', color: '#2b50e0' },
  { taller: 'Pan de masa madre', fecha: '18 de marzo', lugar: 'Cocina', color: '#f7b500' },
  { taller: 'Serigrafía', fecha: '25 de marzo', lugar: 'Sala 1', color: '#ff9ec4' },
].map((cells, index) => ({ cells, image: `/carteles/${index + 1}.svg` }))

export function Demo({ children }: { children: ReactNode }) {
  const { posters: rows, edit, hasFailed } = usePosters(EXAMPLES)
  const [active, setActive] = useState<number>()
  const posters = useRef<HTMLUListElement>(null)

  const focus = (index: number) => {
    setActive(index)
    const poster = posters.current!.children[index] as HTMLElement
    posters.current!.scrollTo({ left: poster.offsetLeft - posters.current!.offsetLeft, behavior: 'smooth' })
  }

  return (
    <>
      <section className="demo" aria-label="Ejemplo que puedes editar" onMouseLeave={() => setActive(undefined)}>
        <ul ref={posters} className="posters" data-active={active !== undefined || undefined}>
          {rows.map(({ cells, image }, index) => (
            <li key={index} data-active={active === index || undefined} onMouseEnter={() => setActive(index)}>
              <img src={image} width="1080" height="1350" alt={`Cartel: ${cells.taller}, ${cells.fecha}, ${cells.lugar}`} />
            </li>
          ))}
        </ul>
        <table>
          <caption>Cambia un dato y mira su cartel.</caption>
          <thead><tr>{COLUMNS.map(column => <th scope="col" key={column}>{column}</th>)}</tr></thead>
          <tbody>
            {rows.map(({ cells }, index) => (
              <tr key={index} data-active={active === index || undefined} onMouseEnter={() => setActive(index)} onFocus={() => focus(index)}>
                {COLUMNS.map(column => (
                  <td key={column}>
                    <input
                      type={column === 'color' ? 'color' : 'text'}
                      aria-label={`${column}, fila ${index + 1}`}
                      value={cells[column]}
                      onChange={event => edit(index, { [column]: event.target.value })}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {hasFailed && <strong className="error" role="alert">No se pudo dibujar el cartel. Recarga la página.</strong>}
      </section>
      {children}
      <Schedule posters={rows} />
    </>
  )
}
