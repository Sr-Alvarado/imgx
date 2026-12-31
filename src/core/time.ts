import { z } from 'zod'

const HHMM = /^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/

export const hhmm = (message: string) => z.string().regex(HHMM, { error: message, abort: true })

export function toMin(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

export function hm(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (minutes === 0) return '0 h 00'
  if (h === 0) return `${m} min`
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`
}

export function workedMin(events: Array<{ start: number; end: number }>): number {
  let sum = 0
  let until = 0
  for (const { start, end } of [...events].sort((a, b) => a.start - b.start)) {
    sum += Math.max(0, end - Math.max(start, until))
    until = Math.max(until, end)
  }
  return sum
}
