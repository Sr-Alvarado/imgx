import { useState } from 'react'
import type { PosterData } from './poster'

export interface DrawnPoster {
  cells: PosterData
  image: string
}

/** Posters that are drawn again every time their data changes. */
export function usePosters(initial: DrawnPoster[]) {
  const [posters, setPosters] = useState(initial)
  const [hasFailed, setHasFailed] = useState(false)

  const edit = async (index: number, change: Partial<PosterData>) => {
    const cells = { ...posters[index].cells, ...change } as PosterData
    setPosters(current => current.with(index, { ...current[index], cells }))
    try {
      const { drawPoster } = await import('./draw')
      const image = await drawPoster(cells)
      setPosters(current => current[index].cells === cells ? current.with(index, { cells, image }) : current)
      setHasFailed(false)
    } catch {
      setHasFailed(true)
    }
  }

  return { posters, edit, hasFailed }
}
