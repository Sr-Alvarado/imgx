import './code-demo.css'
import { usePosters } from './usePosters'

const EXAMPLE = { taller: 'Huerto urbano', fecha: '1 de abril', lugar: 'Terraza', color: '#1fb871' }
const FIELDS = ['taller', 'fecha', 'lugar'] as const

export function CodeDemo() {
  const { posters: [{ cells, image }], edit, hasFailed } = usePosters([{ cells: EXAMPLE, image: '/carteles/5.svg' }])
  return (
    <div className="code-demo">
      <div>
        <h2>También desde tu código</h2>
        <p>Cambia los textos en amarillo y mira el cartel.</p>
        <pre>
          <code>
            {'curl https://api.imgx.mrchasp.com/v1/render/mi-cartel \\\n  -H "Authorization: Bearer TU_CLAVE" \\\n  -H "Content-Type: application/json" \\\n  -d \'{\n'}
            {FIELDS.map((field, index) => (
              <span key={field}>
                {`    "${field}": "`}
                <span
                  role="textbox"
                  aria-label={field}
                  contentEditable="plaintext-only"
                  suppressContentEditableWarning
                  spellCheck={false}
                  onKeyDown={event => event.key === 'Enter' && event.preventDefault()}
                  onInput={event => edit(0, { [field]: event.currentTarget.textContent.replace(/\s+/g, ' ') })}
                >
                  {EXAMPLE[field]}
                </span>
                {index < FIELDS.length - 1 ? '",\n' : '"\n'}
              </span>
            ))}
            {'  }\' \\\n  -o cartel.png'}
          </code>
        </pre>
        {hasFailed && <strong className="error" role="alert">No se pudo dibujar el cartel. Recarga la página.</strong>}
      </div>
      <img src={image} width="1080" height="1350" loading="lazy" alt={`Cartel: ${cells.taller}, ${cells.fecha}, ${cells.lugar}`} />
    </div>
  )
}
