import { z } from 'zod'

export const schema = z.object({ name: z.string(), image: z.string() })

export const config = { name: 'story', description: 'Greeting with shared fields and variables' }

export function slides({ name, image }: Record<string, any>) {
  return ['Hola {{name}}', 'Chau {{name}}'].map(title => ({
    template: 'frame', data: { title }, shared: { image, unused: true }, vars: { name },
  }))
}
