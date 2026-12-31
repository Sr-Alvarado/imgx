import sharp, { type Region } from 'sharp'

export async function imageColor(image: string, width: number, height: number, area: Region): Promise<string> {
  const region = await sharp(Buffer.from(image.split(',')[1], 'base64'))
    .resize(width, height, { fit: 'cover' })
    .extract(area)
    .removeAlpha()
    .toColourspace('srgb')
    .png()
    .toBuffer()
  const { channels } = await sharp(region).stats()
  return `#${channels.map(({ mean }) => Math.round(mean).toString(16).padStart(2, '0')).join('')}`
}

export function contrastColor(hex: string): string {
  const digits = hex.slice(1)
  const pairs = digits.length === 3 ? [...digits].map(digit => digit + digit) : digits.match(/../g)!
  const [r, g, b] = pairs.map((pair) => {
    const channel = parseInt(pair, 16) / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05) ? '#000000' : '#ffffff'
}
