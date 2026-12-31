import { countLines, el, lexer, measure } from 'imgx'

const FONT = 'Inter-Bold'
const HEADINGS = [2, 1.5, 1.17]
const INDENT = 1.1
const LONGEST_WORD = 20

interface Block {
  tokens: any[]
  gap: number
  depth: number
  scale: number
  marker?: string
  quote?: boolean
}

interface Colors {
  text: string
  muted: string
  accent: string
}

const lineHeight = ({ scale }: Block) => (scale > 1 ? 1.2 : 1.35)

function blocksOf(tokens: any[], depth = 0, quote = false): Block[] {
  const blocks: Block[] = []
  let gap = 0
  const add = (block: Partial<Block>) => {
    blocks.push({ tokens: [], gap: blocks.length ? gap : 0, depth, scale: 1, quote, ...block })
    gap = 0.25
  }
  for (const token of tokens) {
    if (token.type === 'space') gap = 0.9
    else if (token.type === 'heading') {
      if (blocks.length) gap = 0.9
      add({ tokens: token.tokens, scale: HEADINGS[token.depth - 1] ?? 1.05 })
      gap = 0.5
    } else if (token.type === 'list') {
      token.items.forEach((item: any, index: number) => {
        const marker = item.task ? (item.checked ? '☑' : '☐') : token.ordered ? `${token.start + index}.` : '•'
        const [first, ...rest] = blocksOf(item.tokens.filter((child: any) => child.type !== 'checkbox'), depth + 1, quote)
        add({ ...first, gap: blocks.length ? gap : 0, marker })
        blocks.push(...rest)
      })
    } else if (token.type === 'blockquote') {
      const [first, ...rest] = blocksOf(token.tokens, depth + 1, true)
      add({ ...first, gap: blocks.length ? gap : 0 })
      blocks.push(...rest)
    } else if (token.type === 'hr') add({ tokens: [token] })
    else add({ tokens: token.tokens ?? [{ type: 'text', text: token.text ?? token.raw.trimEnd() }] })
  }
  return blocks
}

const parse = (markdown: string) => blocksOf(lexer(markdown, { gfm: true, breaks: true }))

const plain = (tokens: any[]): string => tokens.map(token => token.type === 'br' ? '\n' : token.tokens ? plain(token.tokens) : token.text ?? '').join('')

function inline(tokens: any[], colors: Colors): any[] {
  const styles: Record<string, Record<string, any>> = {
    strong: { fontFamily: FONT },
    em: { fontStyle: 'italic' },
    del: { textDecoration: 'line-through' },
    link: { color: colors.accent },
    codespan: { color: colors.accent, fontFamily: FONT },
  }
  return tokens.map(token => {
    if (token.type === 'br') return '\n'
    const content = token.tokens ? inline(token.tokens, colors) : token.text
    return styles[token.type] ? el('span', styles[token.type], content) : el('span', {}, content)
  })
}

/** The largest size, between two limits, at which the text fits the box without cutting its words, and the height it takes. */
export function fitMarkdown(markdown: string, box: { width: number; height: number }, { min, max }: { min: number; max: number }) {
  const blocks = parse(markdown)
  const heightAt = (size: number) => {
    let height = 0
    for (const block of blocks) {
      const style = { font: FONT, size: size * block.scale, width: box.width - block.depth * INDENT * size }
      const lines = plain(block.tokens).split('\n')
      if (lines.some(line => line.split(/\s+/).some(word => word.length <= LONGEST_WORD && measure(word, style) > style.width))) return Infinity
      height += block.gap * size + lines.reduce((total, line) => total + countLines(line, style), 0) * style.size * lineHeight(block)
    }
    return height
  }
  let size = max
  while (size > min && heightAt(size) > box.height) size -= 2
  return { size, height: heightAt(size) }
}

export function markdownNodes(markdown: string, size: number, colors: Colors) {
  return parse(markdown).map(block => {
    const { tokens, gap, depth, scale, marker, quote } = block
    if (tokens[0]?.type === 'hr') return el('div', { flexShrink: 0, height: 2, margin: `${size * 0.7}px 0`, backgroundColor: colors.muted, opacity: 0.4 })
    const indent = INDENT * size
    const text = { fontSize: size * scale, lineHeight: lineHeight(block) }
    return el('div', { display: 'flex', flexShrink: 0, width: '100%', marginTop: gap * size, paddingLeft: depth * indent, position: 'relative' }, [
      marker && el('div', { ...text, position: 'absolute', top: 0, left: (depth - 1) * indent, color: colors.muted, fontFamily: FONT }, marker),
      quote && el('div', { position: 'absolute', top: 0, bottom: 0, left: 0, width: size * 0.12, backgroundColor: colors.muted, opacity: 0.5 }),
      el('div', {
        ...text, flex: 1, color: quote ? colors.muted : colors.text, fontFamily: scale > 1 ? FONT : 'Inter-Regular', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
      }, inline(tokens, colors)),
    ].filter(Boolean))
  })
}
