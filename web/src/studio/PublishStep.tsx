import { useAuth } from '@clerk/react'
import { useEffect, useState } from 'react'
import { ApiError } from '../api'
import { describeError } from '../engine/messages'
import { publishing, type PublisherState } from '../publishing'
import { contentOf, dateOf, localTime, type PostForm } from './post'
import { Pager } from './Preview'
import { variablesIn } from './table'

export interface DrawnRow {
  row: number
  name: string
  images: Blob[]
}

interface PublishStepProps {
  title: string
  rows?: DrawnRow[]
  isCarousel: boolean
  form: PostForm
  onForm: (form: PostForm) => void
  valuesOf: (row: number) => Array<[string, string]>
  columnTitles: string[]
  onBack: () => void
}

interface Shown extends DrawnRow {
  urls: string[]
}

const CAPTION_LENGTH = 2200
const INTERVALS = [[0, 'Todos a la vez'], [1, 'Uno cada día'], [2, 'Uno cada 2 días'], [7, 'Uno cada semana']] as const

const plural = (count: number) => count === 1 ? '1 post' : `${count} posts`

export function PublishStep({ title, rows, isCarousel, form, onForm, valuesOf, columnTitles, onBack }: PublishStepProps) {
  const { getToken } = useAuth()
  const [api] = useState(() => publishing(getToken))
  const [publisher, setPublisher] = useState<PublisherState>()
  const [error, setError] = useState<string>()
  const [shown, setShown] = useState<Shown[]>([])
  const [skipped, setSkipped] = useState<Set<number>>(new Set())
  const [dates, setDates] = useState<Record<number, string>>({})
  const [failures, setFailures] = useState<Record<number, string>>({})
  const [sent, setSent] = useState<Set<number>>(new Set())
  const [isSending, setIsSending] = useState(false)
  const [chosen, setChosen] = useState(0)
  const [slide, setSlide] = useState(0)

  const explain = (err: unknown) => err instanceof ApiError ? describeError(err) : 'No hay conexión con el servidor'

  useEffect(() => { api.publisher().then(setPublisher, err => setError(explain(err))) }, [])
  useEffect(() => {
    const drawn = rows?.map(row => ({ ...row, urls: row.images.map(image => URL.createObjectURL(image)) })) ?? []
    setShown(drawn)
    return () => drawn.forEach(({ urls }) => urls.forEach(url => URL.revokeObjectURL(url)))
  }, [rows])

  const username = publisher?.accounts.find(({ id }) => id === publisher.account)?.username
  const chosenRows = shown.filter(({ row }) => !skipped.has(row) && !sent.has(row))
  const dateFor = (row: number) => dates[row] ?? dateOf(form, chosenRows.findIndex(item => item.row === row))
  const contents = new Map(shown.map(({ row }) => [row, contentOf(form, valuesOf(row))]))
  const unknown = variablesIn([...contents.values()])[0]
  const isTooLong = chosenRows.some(({ row }) => contents.get(row)!.caption.length > CAPTION_LENGTH)
  const isPast = form.isScheduled && chosenRows.some(({ row }) => !dateFor(row) || new Date(dateFor(row)) < new Date())
  const current = shown[Math.min(chosen, shown.length - 1)]
  const isStory = form.kind === 'story'
  const change = (part: Partial<PostForm>) => onForm({ ...form, ...part })

  const submit = async () => {
    setIsSending(true)
    setFailures({})
    const delivered = new Set(sent)
    for (const { row, images } of chosenRows) {
      try {
        await api.create(contents.get(row)!, form.isScheduled ? new Date(dateFor(row)).toISOString() : undefined, images)
        delivered.add(row)
        setSent(new Set(delivered))
      } catch (err) {
        setFailures(found => ({ ...found, [row]: explain(err) }))
      }
    }
    setIsSending(false)
    if (chosenRows.every(({ row }) => delivered.has(row))) location.href = '/publicaciones'
  }

  const columns = columnTitles.length > 0 && <small>Puedes usar columnas: <code>{`{{${columnTitles[0]}}}`}</code></small>

  return (
    <main className="workspace">
      <div className="bar">
        <button type="button" className="link back" disabled={isSending} onClick={onBack}>‹ Volver al diseño</button>
        <h1>{title}</h1>
        <div className="output">
          {isSending && <span role="status">Enviando {plural(chosenRows.length)}…</span>}
          <button type="button" disabled={!username || !chosenRows.length || isSending || isPast || isTooLong || unknown !== undefined} onClick={submit}>
            {form.isScheduled ? 'Programar' : 'Publicar'} {plural(chosenRows.length)}
          </button>
        </div>
      </div>

      <div className="data">
        {error && <strong className="error" role="alert">{error}</strong>}
        {(publisher || error) && !username && <p className="notice">Para publicar, conecta tu Instagram en <a href="/configuracion">Configuración</a>. Lo que escribas aquí se guarda.</p>}
        <section className="post-fields">
          <fieldset className="choice">
            <legend>Tipo</legend>
            <label><input type="radio" name="kind" checked={!isStory} onChange={() => change({ kind: 'feed' })} /> Feed</label>
            <label><input type="radio" name="kind" checked={isStory} disabled={isCarousel} onChange={() => change({ kind: 'story' })} /> Historia</label>
            {isCarousel && <small>Un carrusel solo puede ir en el feed.</small>}
          </fieldset>
          {!isStory && (
            <>
              <label className="field">
                <span className="title"><b>Descripción</b></span>
                <textarea rows={4} value={form.caption} onChange={event => change({ caption: event.target.value })} />
                {columns}
                {isTooLong && <strong className="error">Pasa de {CAPTION_LENGTH} caracteres</strong>}
              </label>
              <label className="field">
                <span className="title"><b>Primer comentario</b></span>
                <textarea rows={2} value={form.firstComment} onChange={event => change({ firstComment: event.target.value })} />
              </label>
            </>
          )}
          {unknown !== undefined && <strong className="error" role="alert">No hay una columna «{unknown}»</strong>}
          <fieldset className="choice">
            <legend>Cuándo</legend>
            <label><input type="radio" name="when" checked={!form.isScheduled} onChange={() => change({ isScheduled: false })} /> Ahora</label>
            <label><input type="radio" name="when" checked={form.isScheduled} onChange={() => change({ isScheduled: true, start: form.start || localTime(new Date(Date.now() + 3_600_000)) })} /> Programar</label>
            {form.isScheduled && (
              <span className="schedule">
                <input type="datetime-local" aria-label="Fecha del primer post" value={form.start} onChange={(event) => { change({ start: event.target.value }); setDates({}) }} />
                {shown.length > 1 && <select aria-label="Cada cuánto" value={form.daysBetween} onChange={(event) => { change({ daysBetween: Number(event.target.value) }); setDates({}) }}>{INTERVALS.map(([days, name]) => <option key={days} value={days}>{name}</option>)}</select>}
              </span>
            )}
            {isPast && <strong className="error">Hay una fecha que ya pasó o está vacía</strong>}
          </fieldset>
          {!isStory && (
            <details>
              <summary>Más opciones</summary>
              <label className="field">
                <span className="title"><b>Colaboradores</b></span>
                <input value={form.collaborators} placeholder="ana, taller.sur" onChange={event => change({ collaborators: event.target.value })} />
                <small>Hasta 3 cuentas. Si aceptan, el post sale también en su perfil.</small>
              </label>
              <label className="field">
                <span className="title"><b>Texto alternativo</b></span>
                <textarea rows={2} value={form.altText} onChange={event => change({ altText: event.target.value })} />
                <small>Describe la imagen a quien no puede verla.</small>
              </label>
            </details>
          )}
        </section>

        <section>
          <div className="heading"><h2>{shown.length === 1 ? 'Tu post' : 'Tus posts'}</h2></div>
          {!rows && <p role="status">Dibujando las imágenes…</p>}
          {rows?.length === 0 && <p>Ninguna fila está completa. Vuelve al diseño y corrígela.</p>}
          <ul className="posts">
            {shown.map(({ row, name, urls }, index) => (
              <li key={row} aria-current={current?.row === row || undefined}>
                <input type="checkbox" aria-label={`Publicar ${name}`} checked={!skipped.has(row) && !sent.has(row)} disabled={sent.has(row) || isSending} onChange={() => setSkipped(new Set(skipped.symmetricDifference(new Set([row]))))} />
                <button type="button" className="tile" onClick={() => { setChosen(index); setSlide(0) }}><img src={urls[0]} alt="" /><b>{name}</b></button>
                {sent.has(row) ? <span>Enviado</span> : form.isScheduled && !skipped.has(row) && <input type="datetime-local" aria-label={`Fecha de ${name}`} value={dateFor(row)} onChange={event => setDates({ ...dates, [row]: event.target.value })} />}
                {failures[row] && <strong className="error" role="alert">{failures[row]}</strong>}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="preview" aria-label="Vista previa">
        {current && (
          <article className="instagram" data-kind={form.kind}>
            <b>{username ?? 'tu_cuenta'}</b>
            <div className="canvas"><img src={current.urls[slide]} alt="Imagen del post" /></div>
            {!isStory && contents.get(current.row)!.caption && <p><b>{username ?? 'tu_cuenta'}</b> {contents.get(current.row)!.caption}</p>}
            {!isStory && contents.get(current.row)!.firstComment && <p className="comment"><b>{username ?? 'tu_cuenta'}</b> {contents.get(current.row)!.firstComment}</p>}
          </article>
        )}
        {current && current.urls.length > 1 && <Pager name="Imagen" position={slide} total={current.urls.length} onMove={setSlide} />}
        {shown.length > 1 && <Pager name="Post" position={shown.indexOf(current)} total={shown.length} onMove={(position) => { setChosen(position); setSlide(0) }} />}
      </section>
    </main>
  )
}
