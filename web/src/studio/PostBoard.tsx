import { useState } from 'react'
import { join, MAX_IMAGES, placeBeside, separate, type PlannedPost } from './post'

export interface BoardImage {
  row: number
  name: string
  urls: string[]
}

interface PostBoardProps {
  posts: PlannedPost[]
  /** What each one is called. */
  noun: string
  images: Map<number, BoardImage>
  /** Stories and carousel templates cannot put images together. */
  canGroup: boolean
  current: PlannedPost
  sent: Set<number>
  failures: Record<number, string>
  isSending: boolean
  /** Only when the posts are scheduled. */
  dateFor?: (post: PlannedPost) => string
  onPosts: (posts: PlannedPost[]) => void
  onShow: (row: number, slide: number) => void
}

type Target = { row: number; isAfter: boolean } | 'apart'

export function PostBoard({ posts, noun, images, canGroup, current, sent, failures, isSending, dateFor, onPosts, onShow }: PostBoardProps) {
  const [picked, setPicked] = useState<number[]>([])
  const [dragged, setDragged] = useState<number>()
  const [target, setTarget] = useState<Target>()
  const [isFull, setIsFull] = useState(false)

  const change = (arranged: PlannedPost[]) => {
    const fits = arranged.every(({ rows }) => rows.length <= MAX_IMAGES)
    setIsFull(!fits)
    if (!fits) return
    onPosts(arranged)
    setPicked([])
  }
  const update = (post: PlannedPost, part: Partial<PlannedPost>) => onPosts(posts.map(other => other === post ? { ...post, ...part } : other))
  const aim = (event: React.DragEvent, next: Target) => {
    if (dragged === undefined) return
    event.preventDefault()
    event.stopPropagation()
    if (JSON.stringify(next) !== JSON.stringify(target)) setTarget(next)
  }
  const drop = (event: React.DragEvent) => {
    if (dragged === undefined || !target) return
    event.preventDefault()
    change(target === 'apart' ? separate(posts, [dragged]) : placeBeside(posts, dragged, target.row, target.isAfter))
  }
  const sideOf = (row: number) => target !== 'apart' && target?.row === row && dragged !== row ? target.isAfter ? 'after' : 'before' : undefined

  return (
    <div className="board" onDragOver={event => aim(event, 'apart')} onDrop={drop}>
      <ol>
        {posts.map((post, index) => {
          const [first] = post.rows
          const count = post.rows.reduce((total, row) => total + images.get(row)!.urls.length, 0)
          const isSent = sent.has(first)
          return (
            <li key={first} aria-current={post === current || undefined} data-skipped={post.isSkipped || undefined} onDragOver={event => aim(event, { row: post.rows.at(-1)!, isAfter: true })}>
              <div className="caption">
                <label><input type="checkbox" checked={!post.isSkipped} disabled={isSent || isSending} onChange={() => update(post, { isSkipped: !post.isSkipped })} /> {noun} {index + 1}</label>
                {count > 1 && <span>{count} imágenes</span>}
                {isSent && <span>Enviado</span>}
              </div>
              <div className="strip">
                {post.rows.flatMap(row => images.get(row)!.urls.map((url, slide) => (
                  <div
                    key={`${row}-${slide}`}
                    className="shot"
                    data-drop={sideOf(row)}
                    data-dragged={dragged === row || undefined}
                    draggable={canGroup && !isSent && !isSending}
                    onDragStart={(event) => {
                      event.dataTransfer.setData('application/x-imgx-image', String(row))
                      event.dataTransfer.effectAllowed = 'move'
                      setDragged(row)
                    }}
                    onDragEnd={() => { setDragged(undefined); setTarget(undefined) }}
                    onDragOver={(event) => {
                      const { left, width } = event.currentTarget.getBoundingClientRect()
                      aim(event, { row, isAfter: event.clientX > left + width / 2 })
                    }}
                  >
                    <button type="button" className="tile" aria-label={`Ver ${images.get(row)!.name}`} onClick={() => onShow(row, slide)}><img src={url} alt="" draggable={false} /></button>
                    {canGroup && !isSent && (
                      <button
                        type="button"
                        className="pick"
                        aria-label={`Elegir ${images.get(row)!.name}`}
                        aria-pressed={picked.includes(row)}
                        disabled={isSending}
                        onClick={() => { setIsFull(false); setPicked(picked.includes(row) ? picked.filter(other => other !== row) : [...picked, row]) }}
                      >
                        {picked.includes(row) ? picked.indexOf(row) + 1 : ''}
                      </button>
                    )}
                  </div>
                )))}
              </div>
              {dateFor && !post.isSkipped && !isSent && <input type="datetime-local" aria-label={`Fecha de ${noun} ${index + 1}`} value={dateFor(post)} disabled={isSending} onChange={event => update(post, { date: event.target.value })} />}
              {failures[first] && <strong className="error" role="alert">{failures[first]}</strong>}
            </li>
          )
        })}
      </ol>
      {dragged !== undefined && posts.some(({ rows }) => rows.length > 1 && rows.includes(dragged)) && <p className="apart" data-active={target === 'apart' || undefined}>Suéltala aquí para un post aparte</p>}
      {isFull && <strong className="error" role="alert">Un post admite hasta {MAX_IMAGES} imágenes</strong>}
      {picked.length > 0 && (
        <div className="picked" role="status">
          <span>{picked.length === 1 ? '1 imagen elegida' : `${picked.length} imágenes elegidas`}</span>
          {picked.length > 1 && <button type="button" onClick={() => change(join(posts, picked))}>Juntar en un post</button>}
          {posts.some(({ rows }) => rows.length > 1 && rows.some(row => picked.includes(row))) && <button type="button" className="quiet" onClick={() => change(separate(posts, picked))}>Separar</button>}
          <button type="button" className="quiet" onClick={() => setPicked([])}>Cancelar</button>
        </div>
      )}
    </div>
  )
}
