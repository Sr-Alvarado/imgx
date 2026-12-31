import { useEffect, useState } from 'react'
import type { EnginePool } from '../engine/pool'
import type { Answer } from '../engine/worker'
import { describeFailure, FORMATS } from './generate'

const TYPING_PAUSE_MS = 120

type Draw = Parameters<EnginePool['run']>[0]

/** Keeps the last picture on screen until the next one is ready. */
export function useDrawing(pool: EnginePool, draw: Draw, key: string) {
  const [drawing, setDrawing] = useState<{ url?: string; error?: string }>({})

  useEffect(() => {
    let isCurrent = true
    const timer = setTimeout(async () => {
      const answer = await pool.run(draw) as Answer<Uint8Array<ArrayBuffer>>
      if (!isCurrent) return
      setDrawing(({ url }) => 'failure' in answer
        ? { url, error: describeFailure(answer.failure) }
        : { url: URL.createObjectURL(new Blob([answer.result], { type: FORMATS.svg })) })
    }, TYPING_PAUSE_MS)
    return () => {
      isCurrent = false
      clearTimeout(timer)
    }
  }, [key])

  useEffect(() => () => { if (drawing.url) URL.revokeObjectURL(drawing.url) }, [drawing.url])

  return drawing
}
