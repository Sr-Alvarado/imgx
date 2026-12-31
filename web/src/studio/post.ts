import type { PostContent } from '../publishing'
import { fillVariables } from './table'

export interface Texts {
  caption: string
  firstComment: string
  collaborators: string
  altText: string
}

export interface PlannedPost {
  /** The rows whose images it shows, in order. */
  rows: number[]
  isSkipped?: boolean
  /** What this post says when the posts do not share their texts. */
  texts?: Texts
  /** Without one, the calendar decides it. */
  date?: string
}

export interface PostForm {
  kind: PostContent['kind']
  posts: PlannedPost[]
  areTextsShared: boolean
  texts: Texts
  isScheduled: boolean
  start: string
  daysBetween: number
}

export const MAX_IMAGES = 20
export const EMPTY_POST: PostForm = { kind: 'feed', posts: [], areTextsShared: true, texts: { caption: '', firstComment: '', collaborators: '', altText: '' }, isScheduled: false, start: '', daysBetween: 1 }

export const onePerRow = (rows: number[]): PlannedPost[] => rows.map(row => ({ rows: [row] }))

/** Rows may have come or gone since the posts were put together. */
export function withRows(posts: PlannedPost[], rows: number[]): PlannedPost[] {
  const kept = posts.map(post => ({ ...post, rows: post.rows.filter(row => rows.includes(row)) })).filter(post => post.rows.length)
  return [...kept, ...onePerRow(rows.filter(row => !kept.some(post => post.rows.includes(row))))]
}

/** The rows become one post, in the given order, where the first of them was. */
export const join = (posts: PlannedPost[], rows: number[]) => posts.flatMap((post) => {
  const rest = post.rows.filter(row => !rows.includes(row))
  return [...post.rows.includes(rows[0]) ? [{ ...post, rows }] : [], ...rest.length ? [{ ...post, rows: rest }] : []]
})

export const separate = (posts: PlannedPost[], rows: number[]) => posts.flatMap((post) => {
  const rest = post.rows.filter(row => !rows.includes(row))
  return rest.length === post.rows.length ? [post] : [...rest.length ? [{ ...post, rows: rest }] : [], ...onePerRow(post.rows.filter(row => rows.includes(row)))]
})

/** Moves an image beside another one, to its post. */
export function placeBeside(posts: PlannedPost[], row: number, neighbor: number, isAfter: boolean): PlannedPost[] {
  if (row === neighbor) return posts
  return posts.flatMap((post) => {
    const rows = post.rows.filter(other => other !== row)
    if (!rows.length) return []
    return [{ ...post, rows: rows.includes(neighbor) ? rows.toSpliced(rows.indexOf(neighbor) + Number(isAfter), 0, row) : rows }]
  })
}

export const localTime = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)

export function dateOf({ start, daysBetween }: PostForm, position: number): string {
  if (!start) return ''
  const date = new Date(start)
  date.setDate(date.getDate() + position * daysBetween)
  return localTime(date)
}

export const textsOf = (form: PostForm, post: PlannedPost) => form.areTextsShared ? form.texts : post.texts ?? form.texts

export function contentOf(kind: PostForm['kind'], texts: Texts, values: Array<[string, string]>): PostContent {
  const filled = fillVariables(texts, values)
  return { kind, ...filled, collaborators: filled.collaborators.split(/[\s,]+/).map(name => name.replace(/^@/, '')).filter(Boolean) }
}
