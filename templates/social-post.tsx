import { image } from 'imgx'
import { z } from 'zod'
import { card, cardConfig, cardFields, cardTheme, isDarkCard } from './lib/card'

export const schema = z.object({
  avatar: image().describe('User avatar URL or path'),
  name: z.string().describe('User display name'),
  handle: z.string().describe('User handle without @'),
  verified: z.boolean().optional().default(false).describe('Show verified badge'),
  text: z.string().max(300).describe('Tweet text content (max 300 chars)'),
  mediaImage: image().optional().describe('Optional attached media image'),
  date: z.string().optional().describe('Timestamp text'),
  replyingTo: z.string().optional().describe('Handle being replied to'),
  quoteAvatar: image().optional().describe('Quoted user avatar'),
  quoteName: z.string().optional().describe('Quoted user name'),
  quoteHandle: z.string().optional().describe('Quoted user handle'),
  quoteText: z.string().optional().describe('Quoted tweet text'),
  quoteVerified: z.boolean().optional().default(false).describe('Quoted user verified'),
  platformLogo: image().describe('Platform logo image URL or path'),
  ...cardFields,
})

export const config = {
  ...cardConfig,
  name: 'social-post',
  description: 'Twitter/X style post mockup',
}

function lucideIcon(type: string, color: string, size: number = 20) {
  const paths: Record<string, string | string[]> = {
    reply: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
    retweet: 'M17 1l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3',
    heart: 'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z',
    share: 'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13',
    verified: [
      'M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z',
      'M9 12l2 2 4-4',
    ],
  }

  const pathData = paths[type]
  const children = Array.isArray(pathData)
    ? pathData.map(d => ({ type: 'path', props: { d } }))
    : [{ type: 'path', props: { d: pathData } }]

  return {
    type: 'svg',
    props: {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: color,
      strokeWidth: 2,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      children,
    },
  }
}

function theme(dark: boolean) {
  return {
    ...cardTheme(dark),
    secondary: dark ? '#71767b' : '#536471',
    quoteBg: dark ? '#16181c' : '#f7f9f9',
    quoteBorder: dark ? '#2f3336' : '#cfd9de',
    verified: '#1d9bf0',
  }
}

function AvatarRow({
  avatar,
  name,
  handle,
  verified,
  dark,
  compact = false,
}: {
  avatar: string
  name: string
  handle: string
  verified: boolean
  dark: boolean
  compact?: boolean
}) {
  const t = theme(dark)
  return {
    type: 'div',
    props: {
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
      },
      children: [
        {
          type: 'img',
          props: {
            src: avatar,
            style: {
              width: compact ? '32px' : '48px',
              height: compact ? '32px' : '48px',
              borderRadius: '50%',
              objectFit: 'cover',
            },
          },
        },
        {
          type: 'div',
          props: {
            style: {
              display: 'flex',
              flexDirection: 'column',
              gap: '2px',
            },
            children: [
              {
                type: 'div',
                props: {
                  style: {
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  },
                  children: [
                    {
                      type: 'span',
                      props: {
                        style: {
                          fontSize: compact ? '16px' : '18px',
                          fontFamily: 'Inter-Bold',
                          color: t.text,
                        },
                        children: name,
                      },
                    },
                    verified
                      ? lucideIcon('verified', t.verified, compact ? 16 : 18)
                      : null,
                  ].filter(Boolean),
                },
              },
              {
                type: 'span',
                props: {
                  style: {
                    fontSize: compact ? '13px' : '14px',
                    fontFamily: 'Inter-Regular',
                    color: t.secondary,
                  },
                  children: `@${handle}`,
                },
              },
            ],
          },
        },
      ],
    },
  }
}

function QuoteBox({
  avatar,
  name,
  handle,
  verified,
  text,
  dark,
}: {
  avatar: string
  name: string
  handle: string
  verified: boolean
  text: string
  dark: boolean
}) {
  const t = theme(dark)
  return {
    type: 'div',
    props: {
      style: {
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: t.quoteBg,
        border: `1px solid ${t.quoteBorder}`,
        borderRadius: '12px',
        padding: '12px',
        marginTop: '12px',
      },
      children: [
        AvatarRow({ avatar, name, handle, verified, dark, compact: true }),
        {
          type: 'div',
          props: {
            style: {
              fontSize: '16px',
              fontFamily: 'Inter-Regular',
              color: t.text,
              marginTop: '8px',
              marginBottom: '16px',
              lineHeight: 1.4,
            },
            children: text,
          },
        },
      ],
    },
  }
}

export default async function SocialPost(data: Record<string, any>) {
  const {
    avatar, name, handle, verified, text, mediaImage, date, replyingTo,
    quoteAvatar, quoteName, quoteHandle, quoteText, quoteVerified, platformLogo,
  } = data
  const dark = await isDarkCard(data)
  const t = theme(dark)

  const cardChildren: any[] = []

  if (replyingTo) {
    cardChildren.push({
      type: 'div',
      props: {
        style: {
          fontSize: '14px',
          fontFamily: 'Inter-Regular',
          color: t.secondary,
          marginTop: '16px',
          marginBottom: '8px',
        },
        children: `Replying to @${replyingTo}`,
      },
    })
  }

  cardChildren.push({
    type: 'div',
    props: {
      style: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
      },
      children: [
        AvatarRow({ avatar, name, handle, verified, dark }),
        {
          type: 'img',
          props: {
            src: platformLogo,
            style: {
              width: '28px',
              height: '28px',
              objectFit: 'contain',
              opacity: 0.6,
            },
          },
        },
      ],
    },
  })

  cardChildren.push({
    type: 'div',
    props: {
      style: {
        fontSize: '23.5px',
        fontFamily: 'Inter-Regular',
        color: t.text,
        lineHeight: 1.4,
        marginTop: '14px',
        marginBottom: '16px',
        wordBreak: 'break-word',
        whiteSpace: 'pre-line',
      },
      children: text,
    },
  })

  if (mediaImage) {
    cardChildren.push({
      type: 'div',
      props: {
        style: {
          display: 'flex',
          marginTop: '14px',
          borderRadius: '16px',
          overflow: 'hidden',
          border: `1px solid ${t.cardBorder}`,
        },
        children: [
          {
            type: 'img',
            props: {
              src: mediaImage,
              style: {
                width: '100%',
                height: '240px',
                objectFit: 'cover',
              },
            },
          },
        ],
      },
    })
  }

  if (quoteText && quoteName && quoteHandle && quoteAvatar) {
    cardChildren.push(
      QuoteBox({
        avatar: quoteAvatar,
        name: quoteName,
        handle: quoteHandle,
        verified: quoteVerified,
        text: quoteText,
        dark,
      }),
    )
  }

  cardChildren.push({
    type: 'div',
    props: {
      style: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: '18px',
        paddingTop: '12px',
        borderTop: `1px solid ${t.cardBorder}`,
      },
      children: [
        {
          type: 'div',
          props: {
            style: { display: 'flex', gap: '40px', alignItems: 'center' },
            children: [
              lucideIcon('reply', t.secondary),
              lucideIcon('retweet', t.secondary),
              lucideIcon('heart', t.secondary),
              lucideIcon('share', t.secondary),
            ],
          },
        },
        date
          ? {
              type: 'span',
              props: {
                style: {
                  fontSize: '14px',
                  fontFamily: 'Inter-Regular',
                  color: t.secondary,
                },
                children: date,
              },
            }
          : null,
      ].filter(Boolean),
    },
  })

  return card(data, dark, cardChildren, { padding: 32 })
}
