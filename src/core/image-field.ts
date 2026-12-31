import { z } from 'zod'

export class ImageSource {
  constructor(readonly path: string) {}
}

export const image = () => z.string().transform(path => new ImageSource(path))
