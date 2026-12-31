import { rasterize } from '#platform'
import { straightPixels } from './raster.js'

export interface Area {
  left: number
  top: number
  width: number
  height: number
}

export function imageColor(image: string, width: number, height: number, area: Area): string {
  const cover = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><image href="${image}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice"/></svg>`
  const crop = { left: area.left, top: area.top, right: area.left + area.width, bottom: area.top + area.height }
  const { data } = rasterize(cover, { crop }, straightPixels)
  const mean = (channel: number) => {
    let sum = 0
    for (let i = channel; i < data.length; i += 4) sum += data[i]
    return Math.round(sum / (data.length / 4))
  }
  return `#${[0, 1, 2].map(channel => mean(channel).toString(16).padStart(2, '0')).join('')}`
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
