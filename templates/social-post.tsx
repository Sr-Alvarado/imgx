import { z } from 'zod'

export const schema = z.object({
  avatar: z.string().describe('User avatar URL or path'),
  name: z.string().describe('User display name'),
  handle: z.string().describe('User handle without @'),
  verified: z.boolean().optional().default(false).describe('Show verified badge'),
  text: z.string().max(300).describe('Tweet text content (max 300 chars)'),
  mediaImage: z.string().optional().describe('Optional attached media image'),
  date: z.string().optional().describe('Timestamp text'),
  replyingTo: z.string().optional().describe('Handle being replied to'),
  quoteAvatar: z.string().optional().describe('Quoted user avatar'),
  quoteName: z.string().optional().describe('Quoted user name'),
  quoteHandle: z.string().optional().describe('Quoted user handle'),
  quoteText: z.string().optional().describe('Quoted tweet text'),
  quoteVerified: z.boolean().optional().default(false).describe('Quoted user verified'),
  darkMode: z.boolean().optional().default(true).describe('Dark mode'),
  platformLogo: z.string().describe('Platform logo image URL or path'),
  watermark: z.string().optional().describe('Watermark image URL or path'),
  watermarkHeight: z.number().optional().default(64).describe('Watermark height in pixels'),
  bgColor: z.string().optional().describe('Background color (hex)'),
  bgGradient: z.string().optional().describe('CSS gradient for background'),
})

export const config = {
  width: 900,
  height: 900,
  fonts: ['Inter-Regular', 'Inter-Bold'],
  name: 'social-post',
  description: 'Twitter/X style post mockup',
  trim: false,
  scale: 2,
}

function lucideIcon(type: 'reply' | 'retweet' | 'heart' | 'share', color: string) {
  const paths: Record<string, string> = {
    reply: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
    retweet: 'M17 1l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3',
    heart: 'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z',
    share: 'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13',
  }

  return {
    type: 'svg',
    props: {
      width: 20,
      height: 20,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: color,
      strokeWidth: 2,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      children: [
        {
          type: 'path',
          props: { d: paths[type] },
        },
      ],
    },
  }
}

function theme(dark: boolean) {
  return {
    cardBg: dark ? '#000000' : '#ffffff',
    cardBorder: dark ? '#2f3336' : '#e1e8ed',
    text: dark ? '#e7e9ea' : '#0f1419',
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
                      ? {
                          type: 'span',
                          props: {
                            style: {
                              fontSize: compact ? '12px' : '14px',
                              color: t.verified,
                            },
                            children: '✓',
                          },
                        }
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
          type: 'p',
          props: {
            style: {
              fontSize: '16px',
              fontFamily: 'Inter-Regular',
              color: t.text,
              marginTop: '8px',
              lineHeight: 1.4,
            },
            children: text,
          },
        },
      ],
    },
  }
}

export default function SocialPost({
  avatar,
  name,
  handle,
  verified,
  text,
  mediaImage,
  date,
  replyingTo,
  quoteAvatar,
  quoteName,
  quoteHandle,
  quoteText,
  quoteVerified,
  darkMode,
  platformLogo,
  watermark,
  watermarkHeight,
  bgColor,
  bgGradient,
}: {
  avatar: string
  name: string
  handle: string
  verified: boolean
  text: string
  mediaImage?: string
  date?: string
  replyingTo?: string
  quoteAvatar?: string
  quoteName?: string
  quoteHandle?: string
  quoteText?: string
  quoteVerified: boolean
  darkMode: boolean
  platformLogo: string
  watermark?: string
  watermarkHeight?: number
  bgColor?: string
  bgGradient?: string
}) {
  const t = theme(darkMode)
  const background = bgGradient
    ? { backgroundImage: bgGradient }
    : { backgroundColor: bgColor ?? (darkMode ? '#0f172a' : '#f1f5f9') }

  const cardChildren: any[] = [
    {
      type: 'div',
      props: {
        style: {
          display: 'flex',
          justifyContent: 'flex-end',
          marginBottom: '8px',
        },
        children: [
          {
            type: 'img',
            props: {
              src: platformLogo,
              style: {
                width: '28px',
                height: '28px',
                opacity: 0.6,
              },
            },
          },
        ],
      },
    },
  ]

  if (replyingTo) {
    cardChildren.push({
      type: 'p',
      props: {
        style: {
          fontSize: '14px',
          fontFamily: 'Inter-Regular',
          color: t.secondary,
          marginBottom: '8px',
        },
        children: `Replying to @${replyingTo}`,
      },
    })
  }

  cardChildren.push(AvatarRow({ avatar, name, handle, verified, dark: darkMode }))

  cardChildren.push({
    type: 'p',
    props: {
      style: {
        fontSize: '23.5px',
        fontFamily: 'Inter-Regular',
        color: t.text,
        lineHeight: 1.4,
        marginTop: '14px',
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
        dark: darkMode,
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

  const rootChildren: any[] = [
    {
      type: 'div',
      props: {
        style: {
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          maxWidth: '94%',
          margin: '24px',
          backgroundColor: t.cardBg,
          borderRadius: '24px',
          border: `1px solid ${t.cardBorder}`,
          padding: '32px',
        },
        children: cardChildren,
      },
    },
  ]

  if (watermark) {
    rootChildren.push({
      type: 'div',
      props: {
        style: {
          position: 'absolute',
          display: 'flex',
          top: '32px',
          right: '32px',
        },
        children: [
          {
            type: 'img',
            props: {
              src: watermark,
              style: {
                height: `${watermarkHeight}px`,
                opacity: 0.7,
              },
            },
          },
        ],
      },
    })
  }

  return {
    type: 'div',
    props: {
      style: {
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        height: '100%',
        ...background,
        fontFamily: 'Inter-Regular',
      },
      children: rootChildren,
    },
  }
}
