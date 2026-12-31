import { expect, it } from 'vitest'
import { hhmm, hm, toMin, workedMin } from '../../src/core/time'

it('formats durations', () => {
  expect([0, 45, 126, 480].map(hm)).toEqual(['0 h 00', '45 min', '2 h 06', '8 h'])
})

it('counts overlapping events once', () => {
  const span = (start: string, end: string) => ({ start: toMin(start), end: toMin(end) })
  expect(workedMin([span('10:00', '11:00'), span('09:00', '10:30'), span('09:15', '09:30')])).toBe(120)
  expect(workedMin([])).toBe(0)
})

it('accepts times from 00:00 to 24:00', () => {
  const accepts = (time: string) => hhmm('bad').safeParse(time).success
  expect(['00:00', '24:00', '24:01', '9:00'].map(accepts)).toEqual([true, true, false, false])
})
