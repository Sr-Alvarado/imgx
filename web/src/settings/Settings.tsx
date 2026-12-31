import { useAuth, useUser } from '@clerk/react'
import { useEffect, useState } from 'react'
import { publishing, type PublisherState } from '../publishing'
import { useAttempt } from '../studio/Dialog'
import './settings.css'

export function Settings() {
  const { getToken } = useAuth()
  const { user } = useUser()
  const [api] = useState(() => publishing(getToken))
  const [publisher, setPublisher] = useState<PublisherState>()
  const [isChangingKey, setIsChangingKey] = useState(false)
  const { isBusy, error, attempt } = useAttempt()
  const isAllowed = user!.publicMetadata.instagram === true
  const load = async () => setPublisher(await api.publisher())

  useEffect(() => {
    if (!isAllowed) return
    const answer = new URLSearchParams(location.search)
    history.replaceState(null, '', location.pathname)
    attempt(async () => {
      const connected = answer.get('accountId')
      if (connected) await api.chooseAccount(connected)
      await load()
      if (answer.has('error')) throw new Error('INSTAGRAM_LOGIN')
    }, { INSTAGRAM_LOGIN: 'Instagram no se conectó. La cuenta tiene que ser Business o Creator' })
  }, [])

  if (!isAllowed) {
    const isRequested = user!.unsafeMetadata.instagram === 'requested'
    return (
      <section className="setting">
        <h2>Publicar en Instagram</h2>
        <p>{isRequested ? 'Solicitud enviada. Cuando la aprobemos, aquí podrás conectar tu cuenta.' : 'Publica y programa tus imágenes desde imgx. Necesitas que aprobemos tu cuenta.'}</p>
        {!isRequested && <button type="button" disabled={isBusy} onClick={() => attempt(async () => { await user!.updateMetadata({ unsafeMetadata: { instagram: 'requested' } }) })}>Pedir permiso</button>}
        {error && <strong className="error" role="alert">{error}</strong>}
      </section>
    )
  }

  const asksKey = isChangingKey || (publisher ? !publisher.hasKey : error !== undefined)
  return (
    <section className="setting">
      <h2>Publicar en Instagram</h2>
      {!publisher && !error && <p role="status">Cargando…</p>}
      {error && <strong className="error" role="alert">{error}</strong>}
      {asksKey && (
        <form onSubmit={(event) => {
          event.preventDefault()
          const key = String(new FormData(event.currentTarget).get('key'))
          attempt(async () => {
            await api.saveKey(key)
            setIsChangingKey(false)
            await load()
          })
        }}>
          <label>Tu clave de Zernio<input name="key" type="password" required autoComplete="off" placeholder="sk_…" /></label>
          <p>Créala en <a href="https://zernio.com/signup" target="_blank" rel="noreferrer">zernio.com</a>. La guardamos cifrada y solo se usa para tus posts.</p>
          <div className="actions">
            <button type="submit" disabled={isBusy}>{isBusy ? 'Comprobando…' : 'Guardar'}</button>
            {isChangingKey && <button type="button" className="quiet" onClick={() => setIsChangingKey(false)}>Cancelar</button>}
          </div>
        </form>
      )}
      {publisher?.hasKey && !asksKey && (
        <>
          {publisher.accounts.length > 0 && (
            <label>Tu cuenta
              <select value={publisher.account ?? ''} disabled={isBusy} onChange={event => attempt(async () => { await api.chooseAccount(event.target.value); await load() })}>
                <option value="" disabled>Elige una</option>
                {publisher.accounts.map(({ id, username }) => <option key={id} value={id}>@{username}</option>)}
              </select>
            </label>
          )}
          {!publisher.accounts.length && <p>Todavía no hay ningún Instagram conectado. Tiene que ser una cuenta Business o Creator.</p>}
          <div className="actions">
            <button type="button" className={publisher.accounts.length ? 'quiet' : undefined} disabled={isBusy} onClick={() => attempt(async () => { location.href = await api.connect() })}>{publisher.accounts.length ? 'Conectar otra' : 'Conectar Instagram'}</button>
            <button type="button" className="quiet" onClick={() => setIsChangingKey(true)}>Cambiar la clave</button>
            <button type="button" className="quiet" disabled={isBusy} onClick={() => confirm('¿Quitar tu clave de Zernio? Lo que tengas programado no se publicará.') && attempt(async () => { await api.removeKey(); await load() })}>Quitar la clave</button>
          </div>
        </>
      )}
    </section>
  )
}
