import { useRef, useState, type FormEvent } from 'react'
import { ApiError, type TemplateSummary } from '../api'
import { describeError } from '../engine/messages'
import type { EnginePool } from '../engine/pool'
import { useDrawing } from './useDrawing'

interface GalleryProps {
  templates: TemplateSummary[]
  pool: EnginePool
  getToken: () => Promise<string>
  onImport: (name: string, url: string, page: number) => Promise<void>
  onRemove: (name: string) => Promise<void>
}

const PLUS = ['M100 100V50A50 50 0 0 1 200 50V100Z', 'M200 100H250A50 50 0 0 1 250 200H200Z', 'M200 200V250A50 50 0 0 1 100 250V200Z', 'M100 200H50A50 50 0 0 1 50 100H100Z']

/** The person's own designs, then the ones for everybody. */
const rank = (template: TemplateSummary) => template.own ? 0 : template.private ? 2 : 1

const templateName = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

function Cover({ template, pool, getToken }: { template: TemplateSummary } & Pick<GalleryProps, 'pool' | 'getToken'>) {
  const { url, error } = useDrawing(pool, async engine => engine.cover({ token: await getToken(), template: template.name, files: new Map() }), template.name)
  return <span className="cover">{url ? <img src={url} alt="" /> : error && 'Sin vista previa'}</span>
}

export function Gallery({ templates, pool, getToken, onImport, onRemove }: GalleryProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [status, setStatus] = useState<{ isBusy: boolean; error?: string }>({ isBusy: false })

  const attempt = async (action: () => Promise<void>) => {
    setStatus({ isBusy: true })
    try {
      await action()
      setStatus({ isBusy: false })
    } catch (err) {
      setStatus({ isBusy: false, error: err instanceof ApiError ? describeError(err) : 'No hay conexión con el servidor' })
    }
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    attempt(() => onImport(templateName(String(data.get('name'))), String(data.get('url')), Number(data.get('page'))))
  }
  const error = status.error && <strong className="error" role="alert">{status.error}</strong>

  return (
    <main className="gallery">
      <h1>Elige un diseño</h1>
      {!dialog.current?.open && error}
      <ul>
        <li>
          <button type="button" className="tile import" onClick={() => { setStatus({ isBusy: false }); dialog.current!.showModal() }}>
            <span className="cover"><svg viewBox="0 0 300 300" aria-hidden="true">{PLUS.map(arm => <path key={arm} d={arm} />)}</svg></span>
            <b>Importar de Canva</b>
            <small>Usa un diseño tuyo</small>
          </button>
        </li>
        {templates.toSorted((a, b) => rank(a) - rank(b)).map(template => (
          <li key={template.name}>
            <a className="tile" href={`#${template.name}`}>
              <Cover template={template} pool={pool} getToken={getToken} />
              <b>{template.title}</b>
              <small>{template.private && 'Solo tú. '}{template.description}</small>
            </a>
            {template.own && <button type="button" className="quiet" disabled={status.isBusy} aria-label={`Borrar ${template.name}`} onClick={() => confirm(`¿Borrar la plantilla «${template.name}»?`) && attempt(() => onRemove(template.name))}>Borrar</button>}
          </li>
        ))}
      </ul>
      <dialog ref={dialog} aria-labelledby="import-title">
        <form onSubmit={submit}>
          <h2 id="import-title">Importar de Canva</h2>
          <p>En Canva, escribe <code>{'{{nombre}}'}</code> donde el texto cambia y comparte el diseño con cualquiera que tenga el enlace.</p>
          <label>Enlace del diseño<input name="url" type="url" required placeholder="https://canva.link/…" /></label>
          <div>
            <label>Nombre<input name="name" required placeholder="Certificado de curso" pattern=".*[A-Za-z0-9].*" title="Usa al menos una letra o un número" /></label>
            <label>Página<input name="page" type="number" min="1" defaultValue="1" required /></label>
          </div>
          {error}
          <div className="actions">
            <button type="submit" disabled={status.isBusy}>{status.isBusy ? 'Importando…' : 'Importar diseño'}</button>
            <button type="button" className="quiet" onClick={() => dialog.current!.close()}>Cancelar</button>
          </div>
        </form>
      </dialog>
    </main>
  )
}
