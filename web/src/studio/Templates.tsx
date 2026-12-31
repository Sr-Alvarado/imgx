import { useState, type FormEvent } from 'react'
import { ApiError, type TemplateSummary } from '../api'
import { describeError } from '../engine/messages'

interface TemplatesProps {
  templates: TemplateSummary[]
  selected?: string
  onSelect: (name: string) => void
  onImport: (name: string, url: string, page: number) => Promise<void>
  onRemove: (name: string) => Promise<void>
}

export function Templates({ templates, selected, onSelect, onImport, onRemove }: TemplatesProps) {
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
    const form = event.currentTarget
    const data = new FormData(form)
    attempt(async () => {
      await onImport(String(data.get('name')), String(data.get('url')), Number(data.get('page')))
      form.reset()
    })
  }
  const list = (own: boolean) => templates.filter(template => template.own === own).map(({ name, description }) => (
    <li key={name}>
      <button type="button" className="template" aria-pressed={name === selected} onClick={() => onSelect(name)}><b>{name}</b><small>{description}</small></button>
      {own && <button type="button" className="quiet" disabled={status.isBusy} aria-label={`Borrar ${name}`} onClick={() => confirm(`¿Borrar la plantilla «${name}»?`) && attempt(() => onRemove(name))}>×</button>}
    </li>
  ))

  return (
    <nav aria-label="Plantillas">
      <h2>Tus plantillas</h2>
      <ul>{list(true)}</ul>
      <details>
        <summary>Importar de Canva</summary>
        <form onSubmit={submit}>
          <label>Enlace<input name="url" type="url" required placeholder="https://canva.link/…" /></label>
          <label>Nombre<input name="name" required placeholder="mi-diseno" pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Minúsculas, números y guiones" /></label>
          <label>Página<input name="page" type="number" min="1" defaultValue="1" required /></label>
          <small>Comparte el diseño con cualquiera que tenga el enlace. Cada {'{{variable}}'} escrita en un texto será un campo.</small>
          <button type="submit" disabled={status.isBusy}>{status.isBusy ? 'Importando…' : 'Importar'}</button>
        </form>
      </details>
      {status.error && <strong className="error" role="alert">{status.error}</strong>}
      <h2>Comunes</h2>
      <ul>{list(false)}</ul>
    </nav>
  )
}
