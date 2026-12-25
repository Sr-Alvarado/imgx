import { z } from 'zod'

export const schema = z.object({
  titles: z.array(z.string()),
  image: z.string(),
  extra: z.string().optional(),
})

export const config = { name: 'pair', description: 'One frame per title' }

export function slides({ titles, image, extra }: Record<string, any>) {
  return titles.map((title: string) => ({ template: 'frame', data: { title, image, ...(extra && { extra }) } }))
}
