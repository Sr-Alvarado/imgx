export const VARIABLE_PATTERN = /\{\{\s*([\p{L}\p{N}_]+)\s*\}\}/gu

const KEY_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

export type CanvaTextStyle = Record<string, string>

const keyIndex = (key: string) => [...key].reduce((index, char) => index * 64 + KEY_ALPHABET.indexOf(char), 0)
const keyName = (index: number) => (index >= 64 ? KEY_ALPHABET[Math.floor(index / 64)] : '') + KEY_ALPHABET[index % 64]

function characterStyles(content: any): CanvaTextStyle[] {
  const changes = new Map<number, CanvaTextStyle[]>()
  let position = 0
  content.D.forEach((delta: number, index: number) => {
    position += delta
    changes.set(position, [...(changes.get(position) ?? []), content.C[index]])
  })

  const styles: CanvaTextStyle[] = []
  let style: CanvaTextStyle = {}
  let fullIndex = 0
  for (const run of content.B as number[]) {
    for (let i = 0; i < Math.abs(run); i++, fullIndex++) {
      for (const change of changes.get(fullIndex) ?? []) {
        style = { ...style }
        for (const [key, value] of Object.entries(change)) {
          const index = keyIndex(key)
          if (index % 2) delete style[keyName(index - 1)]
          else style[key] = value as string
        }
      }
      if (run > 0) styles.push(style)
    }
  }
  return styles
}

export function canvaText(element: any, fontFamily: (style: CanvaTextStyle) => string) {
  const scale = element.e ? element.D / element.e : 1
  const text: string = element.a.C.A.join('')
  const styles = characterStyles(element.a.C)
  for (const match of text.matchAll(VARIABLE_PATTERN)) styles.fill(styles[match.index], match.index, match.index + match[0].length)

  const fontSize = (style: CanvaTextStyle) => parseFloat(style.G) * scale
  const spanStyle = (style: CanvaTextStyle) => ({
    fontFamily: fontFamily(style),
    fontSize: fontSize(style),
    color: style.M,
    letterSpacing: parseFloat(style.W ?? '0') * fontSize(style),
    textTransform: style['0'] ?? 'none',
  })

  const paragraphs: any[] = []
  let spans: any[] = []
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\n') {
      paragraphs.push({
        type: 'div',
        props: {
          style: {
            whiteSpace: 'pre-wrap',
            textAlign: styles[i].c,
            lineHeight: parseFloat(styles[i].Y),
            fontFamily: fontFamily(styles[i]),
            fontSize: fontSize(styles[i]),
          },
          children: spans.length ? spans : ' ',
        },
      })
      spans = []
      continue
    }
    const style = spanStyle(styles[i])
    const previous = spans.at(-1)
    if (previous && JSON.stringify(previous.props.style) === JSON.stringify(style)) previous.props.children += text[i]
    else spans.push({ type: 'span', props: { style, children: text[i] } })
  }

  return {
    paragraphs,
    variables: [...text.matchAll(VARIABLE_PATTERN)].map(match => match[1]),
  }
}
