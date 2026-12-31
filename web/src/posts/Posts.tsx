import { useAuth } from '@clerk/react'
import { useEffect, useState } from 'react'
import { describeError } from '../engine/messages'
import { publishing, type Post, type Publishing } from '../publishing'
import { useAttempt } from '../studio/Dialog'
import { localTime } from '../studio/post'
import './posts.css'

const STATUS: Record<Post['status'], string> = { scheduled: 'Programado', sending: 'Publicando…', accepted: 'Publicando…', published: 'Publicado', failed: 'Falló' }
const DATE = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' })

function Thumbnail({ api, post }: { api: Publishing; post: Post }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!post.images) return
    let isCurrent = true
    let created: string
    api.image(post.id).then((image) => {
      if (!isCurrent) return
      created = URL.createObjectURL(image)
      setUrl(created)
    }, () => undefined)
    return () => {
      isCurrent = false
      if (created) URL.revokeObjectURL(created)
    }
  }, [post.id])
  return <span className="thumbnail">{url && <img src={url} alt="" />}</span>
}

export function Posts() {
  const { getToken } = useAuth()
  const [api] = useState(() => publishing(getToken))
  const [posts, setPosts] = useState<Post[]>()
  const { isBusy, error, attempt } = useAttempt()
  const load = async () => setPosts(await api.posts())

  useEffect(() => {
    const listening = new AbortController()
    const refresh = () => attempt(load)
    refresh()
    api.listen(refresh, listening.signal).catch(() => undefined)
    addEventListener('focus', refresh)
    return () => {
      listening.abort()
      removeEventListener('focus', refresh)
    }
  }, [])

  const change = (action: () => Promise<unknown>) => attempt(async () => { await action(); await load() })

  return (
    <>
      {error && <strong className="error" role="alert">{error}</strong>}
      {!posts && !error && <p role="status">Cargando…</p>}
      {posts?.length === 0 && <p>Aún no hay nada. Abre una plantilla en <a href="/generar">Generar</a> y pulsa «Publicar».</p>}
      <ul className="publications">
        {posts?.map((post) => {
          const { id, status, scheduledFor, content, url, error: problem } = post
          return (
            <li key={id}>
              <Thumbnail api={api} post={post} />
              <div>
                <b data-status={status}>{STATUS[status]}</b>
                {content.kind === 'story' ? 'Historia' : post.images > 1 && `${post.images} imágenes`}
                <time dateTime={scheduledFor}>{DATE.format(new Date(scheduledFor))}</time>
                {content.caption && <p>{content.caption}</p>}
                {problem && <strong className="error">{describeError({ code: problem, message: problem })}</strong>}
              </div>
              <div className="actions">
                {status === 'scheduled' && <input key={scheduledFor} type="datetime-local" aria-label="Cambiar la fecha" defaultValue={localTime(new Date(scheduledFor))} disabled={isBusy} onBlur={({ target: { value, defaultValue } }) => value && value !== defaultValue && change(() => api.reschedule(id, new Date(value).toISOString()))} />}
                {url && <a className="button quiet" href={url} target="_blank" rel="noreferrer">Ver en Instagram</a>}
                {status === 'failed' && <button type="button" className="quiet" disabled={isBusy} onClick={() => change(() => api.reschedule(id))}>Reintentar</button>}
                {(status === 'scheduled' || status === 'failed') && <button type="button" className="quiet" disabled={isBusy} onClick={() => confirm(status === 'scheduled' ? '¿Cancelar este post?' : '¿Quitar este post de la lista?') && change(() => api.remove(id))}>{status === 'scheduled' ? 'Cancelar' : 'Quitar'}</button>}
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}
