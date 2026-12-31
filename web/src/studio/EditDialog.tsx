import type { TemplateSummary } from '../api'
import { Dialog, useAttempt } from './Dialog'

interface EditDialogProps {
  template: TemplateSummary
  onSave: (title: string, description: string) => Promise<void>
  onClose: () => void
}

export function EditDialog({ template, onSave, onClose }: EditDialogProps) {
  const { isBusy, error, attempt } = useAttempt()
  return (
    <Dialog title="Editar plantilla" onClose={onClose}>
      <form onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        attempt(async () => {
          await onSave(String(data.get('title')), String(data.get('description')))
          onClose()
        })
      }}>
        <label>Nombre<input name="title" required maxLength={80} pattern=".*\S.*" title="Escribe un nombre" defaultValue={template.title} /></label>
        <label>Descripción<textarea name="description" maxLength={200} rows={3} defaultValue={template.description} /></label>
        <small>En la API se sigue llamando <code>{template.name}</code>.</small>
        {error && <strong className="error" role="alert">{error}</strong>}
        <div className="actions">
          <button type="submit" disabled={isBusy}>Guardar</button>
          <button type="button" className="quiet" onClick={onClose}>Cancelar</button>
        </div>
      </form>
    </Dialog>
  )
}
