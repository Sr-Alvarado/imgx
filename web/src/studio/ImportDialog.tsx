import type { FormEvent } from 'react'
import { Dialog, useAttempt } from './Dialog'

const templateName = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

interface ImportDialogProps {
  onImport: (name: string, url: string, page: number) => Promise<void>
  onClose: () => void
}

export function ImportDialog({ onImport, onClose }: ImportDialogProps) {
  const { isBusy, error, attempt } = useAttempt()
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    attempt(() => onImport(templateName(String(data.get('name'))), String(data.get('url')), Number(data.get('page'))))
  }

  return (
    <Dialog title="Importar de Canva" onClose={onClose}>
      <form onSubmit={submit}>
        <p>En Canva, escribe <code>{'{{nombre}}'}</code> donde el texto cambia y comparte el diseño con cualquiera que tenga el enlace.</p>
        <label>Enlace del diseño<input name="url" type="url" required placeholder="https://canva.link/…" /></label>
        <div>
          <label>Nombre<input name="name" required placeholder="Certificado de curso" pattern=".*[A-Za-z0-9].*" title="Usa al menos una letra o un número" /></label>
          <label>Página<input name="page" type="number" min="1" defaultValue="1" required /></label>
        </div>
        {error && <strong className="error" role="alert">{error}</strong>}
        <div className="actions">
          <button type="submit" disabled={isBusy}>{isBusy ? 'Importando…' : 'Importar diseño'}</button>
          <button type="button" className="quiet" onClick={onClose}>Cancelar</button>
        </div>
      </form>
    </Dialog>
  )
}
