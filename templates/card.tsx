import { z } from 'zod'

export const schema = z.object({
  title: z.string().describe('Main title'),
  subtitle: z.string().optional().describe('Subtitle below the title'),
  image: z.string().describe('Image path or URL'),
  bgColor: z.string().optional().default('#1a1a2e').describe('Background color hex'),
  textColor: z.string().optional().default('#ffffff').describe('Text color hex'),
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
          type: 'h1',
          props: {
            style: { fontSize: '48px', marginTop: '20px', fontFamily: 'Inter-Regular' },
            children: title,
          },
        },
        subtitle
          ? {
              type: 'h2',
              props: {
                style: {
                  fontSize: '24px',
                  marginTop: '10px',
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
