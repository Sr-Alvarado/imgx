import { color, image as imageField } from 'imgx'
import { z } from 'zod'

export const schema = z.object({
  title: z.string().describe('Main title'),
  subtitle: z.string().optional().describe('Subtitle below the title'),
  image: imageField().describe('Image path or URL'),
  bgColor: color().optional().default('#1a1a2e').describe('Background color hex'),
  textColor: color().optional().default('#ffffff').describe('Text color hex'),
})

export const config = {
  width: 1200,
  height: 630,
  fonts: ['Inter-Regular'],
  name: 'card',
  description: 'Card with title, subtitle and image',
}

export default function Card({
  title,
  subtitle,
  image,
  bgColor,
  textColor,
}: {
  title: string
  subtitle?: string
  image: string
  bgColor: string
  textColor: string
}) {
  return {
    type: 'div',
    props: {
      style: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        height: '100%',
        backgroundColor: bgColor,
        color: textColor,
        padding: '40px',
        boxSizing: 'border-box',
      },
      children: [
        {
          type: 'img',
          props: {
            src: image,
            style: {
              width: '200px',
              height: '200px',
              borderRadius: '50%',
              objectFit: 'cover',
            },
          },
        },
        {
          type: 'div',
          props: {
            style: { fontSize: '48px', marginTop: '20px', marginBottom: '20px', fontFamily: 'Inter-Regular' },
            children: title,
          },
        },
        subtitle
          ? {
              type: 'div',
              props: {
                style: {
                  fontSize: '24px',
                  marginTop: '10px',
                  marginBottom: '20px',
                  opacity: 0.7,
                  fontFamily: 'Inter-Regular',
                },
                children: subtitle,
              },
            }
          : null,
      ].filter(Boolean),
    },
  }
}
