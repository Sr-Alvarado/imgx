import { z } from 'zod'
import { color } from '../../../src/core/image-field'
import { contrastColor } from '../../../src/core/contrast'
import { countLines, measure } from '../../../src/core/text-measure'
import type { ImageTemplate } from '../../../src/types'

const FONT = 'archivo-condensed'
const WIDTH = 1080
const HEIGHT = 1350
const MARGIN = 60
const TILE = 270
const TITLE_HEIGHT = 372
const TITLE_SIZES = [212, 186, 160, 134, 112, 92, 76, 60]
const LINE_HEIGHT = 0.9
const TILES = 12

const SHAPES = [
  'M0 0H270A270 270 0 0 1 0 270Z',
  'M270 0V270A270 270 0 0 1 0 0Z',
  'M270 270H0A270 270 0 0 1 270 0Z',
  'M0 270V0A270 270 0 0 1 270 270Z',
  'M135 0A135 135 0 0 1 135 270A135 135 0 0 1 135 0Z',
  'M0 0H270A135 135 0 0 1 0 0ZM0 135H270A135 135 0 0 1 0 135Z',
  'M0 0A135 135 0 0 1 0 270ZM135 0A135 135 0 0 1 135 270Z',
  'M0 0H270L0 270Z',
]

/** Every letter of the title chooses one tile. */
const tilesOf = (title: string) => {
  const letters = [...title.replace(/\s/g, '').toLowerCase()].map(letter => letter.codePointAt(0)!)
  return letters.length
    ? Array.from({ length: TILES }, (_, index) => {
        const seed = letters[index % letters.length] * 7 + index * 5 + letters.length
        return { shape: SHAPES[seed % SHAPES.length], isInverted: seed % 3 === 0, x: (index % 4) * TILE, y: Math.floor(index / 4) * TILE }
      })
    : []
}

export interface PosterData {
  [field: string]: string
  taller: string
  fecha: string
  lugar: string
  color: string
}

function Poster({ taller, fecha, lugar, color: ground }: PosterData) {
  const ink = contrastColor(ground)
  const paper = ink === '#000000' ? '#ffffff' : '#000000'
  const width = WIDTH - MARGIN * 2
  const fits = (size: number) => countLines(taller, { font: FONT, size, width }) * size * LINE_HEIGHT <= TITLE_HEIGHT
    && taller.split(/\s+/).every(word => measure(word, { font: FONT, size }) <= width)
  const fontSize = TITLE_SIZES.find(fits) ?? TITLE_SIZES.at(-1)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: WIDTH, height: HEIGHT, background: ground, color: ink, fontFamily: FONT }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', padding: `44px ${MARGIN}px 0`, fontSize: 46 }}>
        <span>{fecha}</span>
        <span>{lugar}</span>
      </div>
      <div style={{ display: 'flex', flex: 1, alignItems: 'center', padding: `0 ${MARGIN}px`, fontSize, lineHeight: LINE_HEIGHT, letterSpacing: '-0.02em' }}>{taller}</div>
      <svg width={WIDTH} height={TILE * 3} viewBox={`0 0 ${WIDTH} ${TILE * 3}`}>
        {tilesOf(taller).map(({ shape, isInverted, x, y }) => (
          <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
            {isInverted && <rect width={TILE} height={TILE} fill={ink} />}
            <path d={shape} fill={isInverted ? ground : (x + y) % (TILE * 2) ? ink : paper} />
          </g>
        ))}
      </svg>
    </div>
  )
}

export const poster: ImageTemplate = {
  schema: z.object({ taller: z.string(), fecha: z.string(), lugar: z.string(), color: color() }),
  config: { width: WIDTH, height: HEIGHT, fonts: [FONT], name: 'cartel', description: 'Cartel de un taller' },
  Component: Poster as ImageTemplate['Component'],
}
