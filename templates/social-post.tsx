import { countLines, el, image } from 'imgx'
import { z } from 'zod'
import { card, cardConfig, cardFields, cardTheme, isDarkCard } from './lib/card'
import { fitMarkdown, markdownNodes } from './lib/markdown'

export const schema = z.object({
  avatar: image().describe('User avatar URL or path'),
  name: z.string().describe('User display name'),
  handle: z.string().describe('User handle without @'),
  verified: z.boolean().optional().default(false).describe('Show verified badge'),
  text: z.string().max(300).describe('Post text in Markdown (max 300 chars)'),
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
  width: 1080,
  height: 1350,
  scale: 1,
  name: 'social-post',
  description: 'Twitter/X style post mockup',
}

const VERIFIED = [
  'M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z',
  'M9 12l2 2 4-4',
]

const MIN_OPACITY = 0.9
const MARGIN = 44
const PADDING = 48
const GAP = 32
const CONTENT_WIDTH = config.width - 2 * (MARGIN + PADDING)
const TEXT_SIZE = { min: 20, readable: 36, max: 56 }
const MEDIA_HEIGHT = { min: 200, comfortable: 480 }
const REPLY = { fontSize: 28, lineHeight: 1.3, marginBottom: 20 }
const PROFILE = { avatar: 96, name: 36, handle: 28 }
const QUOTE = { padding: 28, gap: 16, text: { size: 32, lineHeight: 1.4 }, profile: { avatar: 60, name: 28, handle: 22 } }

type Colors = ReturnType<typeof cardTheme>

function profile({ avatar, name, handle, verified }: { avatar: string; name: string; handle: string; verified: boolean }, size: typeof PROFILE, colors: Colors) {
  return el('div', { display: 'flex', alignItems: 'center', gap: size.avatar / 4, flexShrink: 0 }, [
    el('img', { width: size.avatar, height: size.avatar, borderRadius: '50%', objectFit: 'cover' }, undefined, { src: avatar }),
    el('div', { display: 'flex', flexDirection: 'column', gap: 4 }, [
      el('div', { display: 'flex', alignItems: 'center', gap: 10 }, [
        el('span', { fontSize: size.name, fontFamily: 'Inter-Bold', color: colors.text }, name),
        verified && el('svg', {}, VERIFIED.map(d => ({ type: 'path', props: { d } })), {
          width: size.name, height: size.name, viewBox: '0 0 24 24', fill: 'none', stroke: '#1d9bf0', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
        }),
      ].filter(Boolean)),
      el('span', { fontSize: size.handle, color: colors.muted }, handle),
    ]),
  ])
}

function quoteHeight(text: string) {
  const { padding, gap, profile, text: { size, lineHeight } } = QUOTE
  const lines = countLines(text, { font: 'Inter-Regular', size, width: CONTENT_WIDTH - 2 * padding })
  return GAP + 2 * padding + profile.avatar + gap + lines * size * lineHeight
}

export default async function SocialPost(data: Record<string, any>) {
  const { avatar, name, handle, verified, text, mediaImage, date, replyingTo, quoteAvatar, quoteName, quoteHandle, quoteText, quoteVerified, platformLogo, watermark } = data
  const dark = await isDarkCard(data, config)
  const colors = cardTheme(dark)
  const hasQuote = quoteText && quoteName && quoteHandle && quoteAvatar

  const top = watermark ? 2 * MARGIN + watermark.height : MARGIN
  const cardHeight = config.height - top - MARGIN
  const textHeight = cardHeight - 2 * PADDING - PROFILE.avatar - GAP
    - (replyingTo ? REPLY.fontSize * REPLY.lineHeight + REPLY.marginBottom : 0)
    - (mediaImage ? GAP + MEDIA_HEIGHT.comfortable : 0)
    - (hasQuote ? quoteHeight(quoteText) : 0)
  const tightHeight = textHeight + (mediaImage ? MEDIA_HEIGHT.comfortable - MEDIA_HEIGHT.min : 0)
  const readable = fitMarkdown(text, { width: CONTENT_WIDTH, height: textHeight }, { min: TEXT_SIZE.readable, max: TEXT_SIZE.max })
  const fitted = readable.height <= tightHeight
    ? readable
    : fitMarkdown(text, { width: CONTENT_WIDTH, height: tightHeight }, { min: TEXT_SIZE.min, max: TEXT_SIZE.readable })

  const children = [
    replyingTo && el('div', { ...REPLY, flexShrink: 0, color: colors.muted }, `Replying to @${replyingTo}`),
    el('div', { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0, marginBottom: GAP }, [
      profile({ avatar, name, verified, handle: [`@${handle}`, date].filter(Boolean).join(' · ') }, PROFILE, colors),
      el('img', { width: 52, height: 52, objectFit: 'contain', opacity: 0.6 }, undefined, { src: platformLogo }),
    ]),
    ...markdownNodes(text, fitted.size, colors),
    mediaImage && el('div', { display: 'flex', justifyContent: 'center', flexShrink: 0, marginTop: GAP }, [
      el('img', { width: '100%', maxHeight: MEDIA_HEIGHT.comfortable + textHeight - fitted.height, objectFit: 'contain', borderRadius: 20 }, undefined, { src: mediaImage }),
    ]),
    hasQuote && el('div', {
      display: 'flex', flexDirection: 'column', flexShrink: 0, gap: QUOTE.gap, marginTop: GAP, padding: QUOTE.padding, borderRadius: 20,
      backgroundColor: dark ? '#16181c' : '#f7f9f9', border: `1px solid ${colors.cardBorder}`,
    }, [
      profile({ avatar: quoteAvatar, name: quoteName, handle: `@${quoteHandle}`, verified: quoteVerified }, QUOTE.profile, colors),
      el('div', { fontSize: QUOTE.text.size, lineHeight: QUOTE.text.lineHeight, color: colors.text }, quoteText),
    ]),
  ].filter(Boolean)

  return card({ ...data, cardOpacity: Math.max(data.cardOpacity, MIN_OPACITY) }, dark, children, {
    width: config.width - 2 * MARGIN, margin: `${top}px ${MARGIN}px ${MARGIN}px`, maxHeight: cardHeight, padding: PADDING, borderRadius: 32, textWrap: 'balance',
  }, config, MARGIN)
}
