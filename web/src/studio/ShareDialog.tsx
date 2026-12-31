import { useEffect, useState } from 'react'
import type { TemplateSummary } from '../api'
import { Dialog, useAttempt } from './Dialog'

export interface Person {
  user: string
  email: string
}

export interface Sharing {
  list: (name: string) => Promise<Person[]>
  add: (name: string, email: string) => Promise<void>
  remove: (name: string, user: string) => Promise<void>
}

interface ShareDialogProps {
  template: TemplateSummary
  sharing: Sharing
  onClose: () => void
}

export function ShareDialog({ template, sharing, onClose }: ShareDialogProps) {
  const [people, setPeople] = useState<Person[]>([])
  const { isBusy, error, attempt } = useAttempt()
  const load = async () => setPeople(await sharing.list(template.name))

  useEffect(() => { attempt(load) }, [])

  return (
    <Dialog title={`Compartir «${template.title}»`} onClose={onClose}>
      <form onSubmit={(event) => {
        event.preventDefault()
        const form = event.currentTarget
        attempt(async () => {
          await sharing.add(template.name, String(new FormData(form).get('email')))
          form.reset()
          await load()
        })
      }}>
        <p>Podrá usarla para generar imágenes, pero no cambiarla ni borrarla.</p>
        <label>Correo de su cuenta en imgx<input name="email" type="email" required placeholder="ana@ejemplo.com" /></label>
        {error && <strong className="error" role="alert">{error}</strong>}
        {people.length > 0 && (
          <ul>
            {people.map(({ user, email }) => (
              <li key={user}>
                {email}
                <button type="button" className="quiet" disabled={isBusy} aria-label={`Quitar el acceso a ${email}`} onClick={() => attempt(async () => { await sharing.remove(template.name, user); await load() })}>Quitar</button>
              </li>
            ))}
          </ul>
        )}
        <div className="actions">
          <button type="submit" disabled={isBusy}>Compartir</button>
          <button type="button" className="quiet" onClick={onClose}>Cerrar</button>
        </div>
      </form>
    </Dialog>
  )
}
