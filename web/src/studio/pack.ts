import type { FormObject, FormValue } from './data'

/** Several images for one field: each row takes the next one, and they start again when they run out. */
export interface ImagePack {
  pack: string[]
  isRandom: boolean
}

export const isPack = (value: FormValue): value is ImagePack => value != null && typeof value === 'object' && 'pack' in value && 'isRandom' in value

export const imageFor = ({ pack }: ImagePack, row: number) => pack[row % pack.length]

function shuffle(images: string[]) {
  const mixed = [...images]
  for (let last = mixed.length - 1; last > 0; last--) {
    const other = Math.floor(Math.random() * (last + 1))
    ;[mixed[last], mixed[other]] = [mixed[other], mixed[last]]
  }
  return mixed
}

export const packOf = (images: string[], isRandom: boolean): ImagePack =>
  ({ pack: isRandom ? shuffle(images) : images.toSorted((a, b) => a.localeCompare(b, undefined, { numeric: true })), isRandom })

/** Puts in place of each pack the image that belongs to a row. */
export function dealImages(form: FormObject, row: number): FormObject {
  const deal = (value: FormValue): FormValue => {
    if (isPack(value)) return imageFor(value, row)
    if (Array.isArray(value)) return value.map(deal)
    return value && typeof value === 'object' ? dealImages(value, row) : value
  }
  return Object.fromEntries(Object.entries(form).map(([name, value]) => [name, deal(value)]))
}
