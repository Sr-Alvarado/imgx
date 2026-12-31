import { createStore, del, delMany, get, getMany, keys, set, setMany } from 'idb-keyval'
import type { OutputFormat } from '../../../src/types'
import type { FormObject, Table } from './data'
import type { PostForm } from './post'

/** What the person filled in a template. It lives in their browser and never reaches the server. */
export interface Draft {
  /** The fields it was filled for: when the template changes them, the draft no longer fits. */
  fields: string
  table: Table
  extras: Record<string, string>
  design: FormObject
  fileName: string
  format: OutputFormat
  isFitted: boolean
  post: PostForm
}

const store = createStore('imgx', 'drafts')

const imageKeys = async (id: string) => (await keys<IDBValidKey>(store)).filter((key): key is [string, string] => Array.isArray(key) && key[0] === id)

export async function loadDraft(id: string, fields: string) {
  const draft = await get<Draft>(id, store)
  if (draft?.fields !== fields) return
  const found = await imageKeys(id)
  const files = await getMany<File>(found, store)
  return { ...draft, images: new Map(found.map(([, name], index) => [name, files[index]])) }
}

export const saveDraft = (id: string, draft: Draft) => set(id, draft, store)

/** Each image is saved once, apart from the texts, which change with every key. */
export const saveImages = (id: string, images: Array<[name: string, file: File]>) => setMany(images.map(([name, file]) => [[id, name], file]), store)

const coverKey = (id: string) => `${id}/cover`

/** The last image made with the template, for its card in the gallery. It stays when the draft is cleared. */
export const loadCover = (id: string) => get<Uint8Array<ArrayBuffer>>(coverKey(id), store)
export const saveCover = (id: string, svg: Uint8Array<ArrayBuffer>) => set(coverKey(id), svg, store)
export const removeCover = (id: string) => del(coverKey(id), store)

export async function removeDraft(id: string) {
  await del(id, store)
  await delMany(await imageKeys(id), store)
}
