import { useAuth } from '@clerk/react'
import { useEffect, useState } from 'react'
import { ApiError } from '../api'
import { describeError } from '../engine/messages'
import { publishing, type PublisherState } from '../publishing'
import { contentOf, dateOf, localTime, MAX_IMAGES, onePerRow, textsOf, withRows, type PlannedPost, type PostForm, type Texts } from './post'
import { PostBoard, type BoardImage } from './PostBoard'
import './publish.css'
import { variablesIn } from './table'

export interface DrawnRow {
  row: number
  name: string
  images: Blob[]
}

interface PublishStepProps {
  rows?: DrawnRow[]
  isCarousel: boolean
  form: PostForm
  onForm: (form: PostForm) => void
  valuesOf: (row: number) => Array<[string, string]>
  columnTitles: string[]
  onBack: () => void
}

const CAPTION_LENGTH = 2200
const INTERVALS = [[0, 'Todos a la vez'], [1, 'Uno cada día'], [2, 'Uno cada 2 días'], [7, 'Uno cada semana']] as const
const HOUR_MS = 3_600_000

const plural = (count: number, kind: PostForm['kind']) => kind === 'story' ? count === 1 ? '1 historia' : `${count} historias` : count === 1 ? '1 post' : `${count} posts`

export function PublishStep({ rows, isCarousel, form, onForm, valuesOf, columnTitles, onBack }: PublishStepProps) {
  const { getToken } = useAuth()
  const [api] = useState(() => publishing(getToken))
  const [publisher, setPublisher] = useState<PublisherState>()
  const [error, setError] = useState<string>()
  const [images, setImages] = useState<Map<number, BoardImage>>()
  const [failures, setFailures] = useState<Record<number, string>>({})
  const [sent, setSent] = useState<Set<number>>(new Set())
  const [requestKeys] = useState(() => new Map<string, string>())
  const [isSending, setIsSending] = useState(false)
  const [shown, setShown] = useState({ row: 0, slide: 0 })

  const explain = (err: unknown) => err instanceof ApiError ? describeError(err) : 'No hay conexión con el servidor'

  useEffect(() => { api.publisher().then(setPublisher, err => setError(explain(err))) }, [])
  useEffect(() => {
    if (!rows) return
    const drawn = rows.map(({ row, name, images }): [number, BoardImage] => [row, { row, name, urls: images.map(image => URL.createObjectURL(image)) }])
    setImages(new Map(drawn))
    return () => drawn.forEach(([, { urls }]) => urls.forEach(url => URL.revokeObjectURL(url)))
  }, [rows])

  const isStory = form.kind === 'story'
  const username = publisher?.accounts.find(({ id }) => id === publisher.account)?.username
  const rowNumbers = [...images?.keys() ?? []]
  const posts = withRows(form.posts, rowNumbers)
  const chosen = posts.filter(({ rows: [first], isSkipped }) => !isSkipped && !sent.has(first))
  const dateFor = (post: PlannedPost) => post.date ?? dateOf(form, chosen.indexOf(post))
  const contents = new Map(posts.map(post => [post, contentOf(form.kind, textsOf(form, post), valuesOf(post.rows[0]))]))
  const change = (part: Partial<PostForm>) => onForm({ ...form, ...part })
  const setCalendar = (part: Partial<PostForm>) => change({ ...part, posts: posts.map(({ date: _, ...post }) => post) })

  const unknown = isStory ? undefined : variablesIn(chosen.map(post => contents.get(post)))[0]
  const isTooLong = !isStory && chosen.some(post => contents.get(post)!.caption.length > CAPTION_LENGTH)
  const isPast = form.isScheduled && chosen.some(post => !dateFor(post) || new Date(dateFor(post)) < new Date())

  const current = posts.find(post => post.rows.includes(shown.row)) ?? posts[0]
  const slides = current?.rows.flatMap(row => images!.get(row)!.urls.map((url, slide) => ({ row, slide, url }))) ?? []
  const position = Math.max(0, slides.findIndex(({ row, slide }) => row === shown.row && slide === shown.slide))
  const texts = current && textsOf(form, current)
  const write = (part: Partial<Texts>) => {
    const written = { ...texts!, ...part }
    change(form.areTextsShared ? { texts: written } : { posts: posts.map(post => post === current ? { ...post, texts: written } : post) })
  }

  const submit = async () => {
    setIsSending(true)
    setFailures({})
    const files = new Map(rows!.map(({ row, images }) => [row, images]))
    let failed = 0
    for (const post of chosen) {
      try {
        const scheduledFor = form.isScheduled ? new Date(dateFor(post)).toISOString() : undefined
        const request = JSON.stringify([contents.get(post), scheduledFor, post.rows])
        requestKeys.set(request, requestKeys.get(request) ?? crypto.randomUUID())
        await api.create(contents.get(post)!, scheduledFor, post.rows.flatMap(row => files.get(row)!), requestKeys.get(request)!)
        setSent(done => new Set([...done, ...post.rows]))
      } catch (err) {
        failed++
        setFailures(found => ({ ...found, [post.rows[0]]: explain(err) }))
      }
    }
    setIsSending(false)
    if (!failed) location.href = '/publicaciones'
  }

  const canGroup = !isStory && !isCarousel
  const account = username ?? 'tu_cuenta'

  return (
    <main className="workspace publish">
      <div className="bar">
        <button type="button" className="link back" disabled={isSending} onClick={onBack}>‹ Volver al diseño</button>
        <div className="segments" role="group" aria-label="Tipo">
          <label><input type="radio" name="kind" checked={!isStory} onChange={() => change({ kind: 'feed' })} />Feed</label>
          <label title={isCarousel ? 'Un carrusel solo puede ir en el feed' : undefined}><input type="radio" name="kind" checked={isStory} disabled={isCarousel} onChange={() => change({ kind: 'story', posts: onePerRow(rowNumbers) })} />Historia</label>
        </div>
        <div className="output">
          {isSending && <span role="status">Enviando…</span>}
          <button type="button" disabled={!username || !chosen.length || isSending || isPast || isTooLong || unknown !== undefined} onClick={submit}>
            {form.isScheduled ? 'Programar' : 'Publicar'} {plural(chosen.length, form.kind)}
          </button>
        </div>
      </div>

      <div className="data">
        {error && <strong className="error" role="alert">{error}</strong>}
        {(publisher || error) && !username && <p className="notice">Para publicar, conecta tu Instagram en <a href="/configuracion">Configuración</a>. Lo que escribas aquí se guarda.</p>}
        <div className="heading">
          <h1>{images ? plural(posts.length, form.kind) : 'Publicar'}</h1>
          {canGroup && rowNumbers.length > 1 && (
            <>
              <div className="actions">
                <button type="button" className="quiet" aria-pressed={posts.every(post => post.rows.length === 1)} disabled={isSending || sent.size > 0} onClick={() => change({ posts: onePerRow(rowNumbers) })}>Cada imagen, un post</button>
                <button type="button" className="quiet" aria-pressed={posts.length === 1} disabled={isSending || sent.size > 0 || rowNumbers.length > MAX_IMAGES} title={rowNumbers.length > MAX_IMAGES ? `Un post admite hasta ${MAX_IMAGES} imágenes` : undefined} onClick={() => change({ posts: [{ ...posts[0], rows: rowNumbers }] })}>Todas en un post</button>
              </div>
              <p>Arrastra una imagen junto a otra para juntarlas, o elígelas con su círculo.</p>
            </>
          )}
        </div>
        {!images && <p role="status">Dibujando las imágenes…</p>}
        {images?.size === 0 && <p>Ninguna fila está completa. Vuelve al diseño y corrígela.</p>}
        {current && (
          <PostBoard
            posts={posts}
            noun={isStory ? 'Historia' : 'Post'}
            images={images!}
            canGroup={canGroup}
            current={current}
            sent={sent}
            failures={failures}
            isSending={isSending}
            dateFor={form.isScheduled ? dateFor : undefined}
            onPosts={arranged => change({ posts: arranged })}
            onShow={(row, slide) => setShown({ row, slide })}
          />
        )}
      </div>

      <aside aria-label="El post elegido">
        {texts && (
          <>
            <article className="instagram" data-kind={form.kind}>
              <header><i>{account[0].toUpperCase()}</i><b>{account}</b></header>
              <div className="shown">
                <img src={slides[position].url} alt="Imagen del post" />
                {position > 0 && <button type="button" aria-label="Imagen anterior" onClick={() => setShown(slides[position - 1])}>‹</button>}
                {position < slides.length - 1 && <button type="button" aria-label="Imagen siguiente" onClick={() => setShown(slides[position + 1])}>›</button>}
              </div>
              {slides.length > 1 && <div className="dots" aria-label={`Imagen ${position + 1} de ${slides.length}`}>{slides.map((_, index) => <i key={index} data-active={index === position || undefined} />)}</div>}
              {!isStory && (
                <div className="texts">
                  <label><b>Descripción</b><textarea rows={3} placeholder="Escribe la descripción…" value={texts.caption} disabled={isSending} onChange={event => write({ caption: event.target.value })} /></label>
                  <label><b>Primer comentario</b><textarea rows={1} placeholder="Escribe un comentario…" value={texts.firstComment} disabled={isSending} onChange={event => write({ firstComment: event.target.value })} /></label>
                  {columnTitles.length > 0 && <small>{variablesIn(texts).length > 0 ? <>Se publicará: {contents.get(current)!.caption || contents.get(current)!.firstComment}</> : <>Usa <code>{`{{${columnTitles[0]}}}`}</code> para poner el dato de cada fila.</>}</small>}
                </div>
              )}
            </article>
            {isTooLong && <strong className="error" role="alert">Una descripción pasa de {CAPTION_LENGTH} caracteres</strong>}
            {unknown !== undefined && <strong className="error" role="alert">No hay una columna «{unknown}»</strong>}
            {!isStory && posts.length > 1 && <label className="check"><input type="checkbox" checked={form.areTextsShared} onChange={event => change({ areTextsShared: event.target.checked })} /> Los mismos textos en todos los posts</label>}
            <section>
              <div className="segments" role="group" aria-label="Cuándo">
                <label><input type="radio" name="when" checked={!form.isScheduled} onChange={() => change({ isScheduled: false })} />Ahora</label>
                <label><input type="radio" name="when" checked={form.isScheduled} onChange={() => change({ isScheduled: true, start: form.start || localTime(new Date(Date.now() + HOUR_MS)) })} />Programar</label>
              </div>
              {form.isScheduled && (
                <div className="schedule">
                  <input type="datetime-local" aria-label="Fecha del primer post" value={form.start} onChange={event => setCalendar({ start: event.target.value })} />
                  {posts.length > 1 && <select aria-label="Cada cuánto" value={form.daysBetween} onChange={event => setCalendar({ daysBetween: Number(event.target.value) })}>{INTERVALS.map(([days, name]) => <option key={days} value={days}>{name}</option>)}</select>}
                </div>
              )}
              {isPast && <strong className="error">Hay una fecha que ya pasó o está vacía</strong>}
            </section>
            {!isStory && (
              <details>
                <summary>Colaboradores y texto alternativo</summary>
                <label><b>Colaboradores</b><input value={texts.collaborators} placeholder="ana, taller.sur" onChange={event => write({ collaborators: event.target.value })} /></label>
                <small>Hasta 3 cuentas. Si aceptan, el post sale también en su perfil.</small>
                <label><b>Texto alternativo</b><textarea rows={2} value={texts.altText} onChange={event => write({ altText: event.target.value })} /></label>
                <small>Describe la imagen a quien no puede verla.</small>
              </details>
            )}
          </>
        )}
      </aside>
    </main>
  )
}
