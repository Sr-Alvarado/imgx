import { useEffect, useState } from 'react'
import type { EnginePool } from '../engine/pool'
import type { Job } from '../engine/worker'
import { useDrawing } from './useDrawing'

interface PagerProps {
  name: string
  position: number
  total: number
  onMove: (position: number) => void
}

export const Pager = ({ name, position, total, onMove }: PagerProps) => (
  <div className="pager">
    <button type="button" className="quiet" aria-label={`${name} anterior`} disabled={position === 0} onClick={() => onMove(position - 1)}>‹</button>
    <span>{name} {position + 1} de {total}</span>
    <button type="button" className="quiet" aria-label={`${name} siguiente`} disabled={position === total - 1} onClick={() => onMove(position + 1)}>›</button>
  </div>
)

interface PreviewProps {
  pool: EnginePool
  job: () => Promise<Job>
  data: Record<string, unknown>
  images: string[]
  fit: string[]
  isCarousel: boolean
  isExample: boolean
  row: number
  rowCount: number
  onRow: (row: number) => void
}

export function Preview({ pool, job, data, images, fit, isCarousel, isExample, row, rowCount, onRow }: PreviewProps) {
  const [slides, setSlides] = useState<number[]>([])
  const [slide, setSlide] = useState(0)
  const key = JSON.stringify([data, images, fit])
  const { url, error } = useDrawing(pool, async engine => engine.draw(await job(), data, 'svg', fit, slides[slide]), `${key}${slides[slide]}`)

  useEffect(() => {
    if (!isCarousel) return
    let isCurrent = true
    pool.run(async engine => engine.slides(await job(), data)).then((answer) => {
      if (!isCurrent || 'failure' in answer) return
      setSlides(answer.result)
      setSlide(current => Math.min(current, answer.result.length - 1))
    })
    return () => { isCurrent = false }
  }, [key])

  return (
    <section className="preview" aria-label="Vista previa">
      <div className="canvas">{url ? <img src={url} alt="Vista previa de la imagen" data-stale={error ? '' : undefined} /> : !error && <p role="status">Dibujando…</p>}</div>
      {error && <strong className="error" role="alert">{error}</strong>}
      {isExample && <p>Es un ejemplo. Escribe tus datos y cambiará.</p>}
      {slides.length > 1 && <Pager name="Imagen" position={slide} total={slides.length} onMove={setSlide} />}
      {rowCount > 1 && <Pager name="Fila" position={row} total={rowCount} onMove={onRow} />}
    </section>
  )
}
