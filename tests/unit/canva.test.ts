import { expect, it } from 'vitest'
import { readCanvaDesign } from '../../src/core/canva-design'
import { canvaPage } from '../../src/core/canva-page'
import { canvaTemplate } from '../../src/core/canva-template'

const text = 'Hola {{nombre}}, it\'s día 1\n'
const bootstrap = {
  page: {
    Pm: {
      N: { C: [{ A: 'F1', C: 'Titillium Web', D: [
        { style: 'REGULAR', weight: 400, files: [{ url: 'https://fonts.test/regular.otf', format: 'OTF' }] },
        { style: 'SEMI_BOLD', weight: 600, files: [{ url: 'https://fonts.test/semibold.woff', format: 'WOFF' }] },
      ] }] },
      E: { draft: { content: { D: 'Diseño', A: [{
        B: 'PORTADA',
        C: { A: 29.7, B: 21, C: 'A' },
        D: { C: '#fafafa' },
        E: [
          { 'A?': 'J', A: 0, B: 0, D: 100, C: 50, a: { D: 64, C: 64 }, b: [{ A: 'M0 0H64V64H0z', B: { C: '#ff0000' } }] },
          { 'A?': 'K', A: 10, B: 20, D: 400, C: 80, a: { C: {
            A: [text],
            B: [5, -3, text.length],
            C: [{ C: 'F1,1', G: '20', M: '#111111', c: 'center', Y: '1.4' }, { I: 'semibold' }, { J: true }],
            D: [0, 8, 6],
          } } },
        ],
      }] } } },
    },
  },
}

const literal = JSON.stringify(JSON.stringify(bootstrap)).slice(1, -1).replaceAll('\\"', '\\x22').replaceAll("'", "\\'")
const html = `<html><script>window['bootstrap'] = JSON.parse('${literal}');</script></html>`

it('imports a Canva page with its variables and styles', () => {
  const design = readCanvaDesign(html)
  expect(design.title).toBe('Diseño')

  const page = canvaPage(design, design.pages[0])
  expect(page).toMatchObject({ name: 'PORTADA', width: 1123, height: 794, variables: ['nombre'], images: [] })
  expect([...page.fonts.keys()]).toEqual(['TitilliumWeb-Regular', 'TitilliumWeb-SemiBold'])

  const template = canvaTemplate({ config: { name: 'portada', width: page.width, height: page.height, fonts: [] }, variables: page.variables, images: {}, tree: page.tree })
  const tree = template.Component(template.schema.parse({ nombre: 'Ana "A"' }))
  const spans = tree.props.children[1].props.children[0].props.children
  expect(spans.map((span: any) => [span.props.children, span.props.style.fontFamily])).toEqual([
    ['Hola ', 'TitilliumWeb-Regular'],
    ['Ana "A"', 'TitilliumWeb-SemiBold'],
    [", it's día 1", 'TitilliumWeb-Regular'],
  ])
  expect(() => template.schema.parse({})).toThrow()
})
