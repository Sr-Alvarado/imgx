import { downloadZip } from 'client-zip'
import { useState } from 'react'
import { download } from './download'
import type { Picture, Problem } from './generate'

const PAGE = 60

export function Results({ pictures, problems, hasTable, archiveName }: { pictures: Picture[]; problems: Problem[]; hasTable: boolean; archiveName: string }) {
  const [shown, setShown] = useState(PAGE)
  const listed = problems.flatMap(({ row, message, fields }) => {
    const place = hasTable ? `Fila ${row}: ` : ''
    return message ? [`${place}${message}`] : fields.map(field => `${place}${field.path} — ${field.message}`)
  })
  return (
    <>
      {listed.length > 0 && (
        <div className="problems" role="alert">
          <strong>{hasTable ? `${problems.length} ${problems.length === 1 ? 'problema' : 'problemas'}` : 'No se pudo generar'}</strong>
          <ul>{listed.slice(0, PAGE).map((text, index) => <li key={index}>{text}</li>)}</ul>
          {listed.length > PAGE && <p>Y {listed.length - PAGE} más.</p>}
        </div>
      )}
      {pictures.length > 1 && (
        <button type="button" onClick={async () => download(await downloadZip(pictures.map(({ name, blob }) => ({ name, input: blob }))).blob(), `${archiveName}.zip`)}>
          Descargar todas (ZIP)
        </button>
      )}
      <div className="results">
        {pictures.slice(0, shown).map(({ name, url, blob }) => (
          <figure key={url}>
            {blob.type === 'application/pdf' ? <a className="pdf" href={url} target="_blank" rel="noreferrer">Ver PDF</a> : <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={name} loading="lazy" /></a>}
            <figcaption><span title={name}>{name}</span><a className="button quiet" href={url} download={name}>Descargar</a></figcaption>
          </figure>
        ))}
      </div>
      {pictures.length > shown && <button type="button" className="quiet" onClick={() => setShown(shown + PAGE)}>Ver más imágenes ({pictures.length - shown})</button>}
    </>
  )
}
