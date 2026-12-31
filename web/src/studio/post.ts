import type { PostContent } from '../publishing'
import { fillVariables } from './table'

export interface PostForm {
  kind: PostContent['kind']
  caption: string
  firstComment: string
  collaborators: string
  altText: string
  isScheduled: boolean
  start: string
  daysBetween: number
}

export const EMPTY_POST: PostForm = { kind: 'feed', caption: '', firstComment: '', collaborators: '', altText: '', isScheduled: false, start: '', daysBetween: 1 }

export const localTime = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)

export function dateOf({ start, daysBetween }: PostForm, position: number): string {
  if (!start) return ''
  const date = new Date(start)
  date.setDate(date.getDate() + position * daysBetween)
  return localTime(date)
}

export function contentOf({ kind, caption, firstComment, collaborators, altText }: PostForm, values: Array<[string, string]>): PostContent {
  const filled = fillVariables({ caption, firstComment, collaborators, altText }, values)
  return { kind, ...filled, collaborators: filled.collaborators.split(/[\s,]+/).map(name => name.replace(/^@/, '')).filter(Boolean) }
}
