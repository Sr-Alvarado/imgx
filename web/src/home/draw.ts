import { drawImage, prepareImages } from '../../../src/core/pipeline'
import { fetchEmoji } from '../api'
import font from './archivo-condensed.ttf?url'
import { poster, type PosterData } from './poster'

const options = {
  assets: {
    template: () => Promise.reject(new Error('The home page has only one template')),
    font: async () => (await fetch(font)).arrayBuffer(),
    emoji: fetchEmoji,
    image: async (path: string) => (await fetch(path)).bytes(),
  },
  fit: [],
}

export async function drawPoster(data: PosterData): Promise<string> {
  const { value: image } = await prepareImages('cartel', poster, data, options).next()
  return `data:image/svg+xml,${encodeURIComponent(new TextDecoder().decode(await drawImage(image!, 'svg', options)))}`
}
