import satori, { type SatoriOptions } from 'satori'

const SEARCH_STEPS = 8
const SCALED_PROPERTIES = new Set(['fontSize', 'letterSpacing'])

function scaleText(node: any, factor: number): any {
  if (Array.isArray(node)) return node.map(child => scaleText(child, factor))
  if (typeof node !== 'object') return node
  const style = Object.fromEntries(Object.entries(node.props.style ?? {}).map(([property, value]) =>
    [property, SCALED_PROPERTIES.has(property) ? (value as number) * factor : value]))
  return { ...node, props: { ...node.props, style, children: scaleText(node.props.children, factor) } }
}

async function contentHeight(box: any, fonts: SatoriOptions['fonts']) {
  let height = 0
  await satori(
    { type: 'div', props: { style: { display: 'flex', flexDirection: 'column', width: box.props.style.width }, children: box.props.children } },
    { width: box.props.style.width, fonts, onNodeDetected: node => { height = Math.max(height, node.top + node.height) } },
  )
  return height
}

async function fitBox(box: any, fonts: SatoriOptions['fonts']) {
  if (await contentHeight(box, fonts) <= box.props.style.height) return box
  let [low, high] = [0, 1]
  for (let step = 0; step < SEARCH_STEPS; step++) {
    const factor = (low + high) / 2
    if (await contentHeight(scaleText(box, factor), fonts) <= box.props.style.height) low = factor
    else high = factor
  }
  return scaleText(box, low)
}

export async function fitText(node: any, variables: string[], fonts: SatoriOptions['fonts']): Promise<any> {
  if (Array.isArray(node)) return Promise.all(node.map(child => fitText(child, variables, fonts)))
  if (typeof node !== 'object') return node
  if (node.props.variables?.some((variable: string) => variables.includes(variable))) return fitBox(node, fonts)
  return { ...node, props: { ...node.props, children: await fitText(node.props.children, variables, fonts) } }
}
