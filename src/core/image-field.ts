import { z } from 'zod'

export class ImageSource {
  constructor(readonly path: string) {}
}

export const image = () => z.string().meta({ format: 'image' }).transform(path => new ImageSource(path))

export const imagePath = () => z.string().meta({ format: 'image' })

export const color = () => z.string().meta({ format: 'color' })
