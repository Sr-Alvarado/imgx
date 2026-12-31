import { image } from 'imgx'
import { z } from 'zod'

export const schema = z.object({
  title: z.string(),
  image: image(),
})

export const config = {
  width: 400,
  height: 300,
  fonts: ['Inter-Regular'],
  name: 'frame',
  description: 'Image with rounded corners and a bordered title',
  trim: false,
}

export default function Frame({ title, image }: { title: string; image: string }) {
  return {
    type: 'div',
    props: {
      style: { display: 'flex', flexDirection: 'column', width: '100%', height: '100%', backgroundColor: '#f4f1ea' },
      children: [
        { type: 'img', props: { src: image, style: { width: '400px', height: '240px', borderRadius: '24px' } } },
        {
          type: 'div',
          props: {
            style: { fontFamily: 'Inter-Regular', fontSize: '24px', border: '4px solid #0077aa', padding: '4px' },
            children: title,
          },
        },
      ],
    },
  }
}
