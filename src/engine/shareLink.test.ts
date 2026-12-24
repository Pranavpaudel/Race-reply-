import { expect, test } from 'vitest'
import type { Driver } from '../data/types.ts'
import { readMoment, readRace, writeMoment } from './shareLink.ts'

const drivers = ['VER', 'NOR', 'RUS'].map((code) => ({ code }) as Driver)
const defaults = { time: 0, speed: 1, selected: 0, rival: 1 } as const

test('a written link reads back as the same moment', () => {
  const moment = { time: 2412, speed: 20, selected: 2, rival: 0 } as const
  expect(readMoment(writeMoment('2023-las-vegas', moment, drivers), drivers, defaults)).toEqual(moment)
})

test('nonsense in the address falls back to the defaults', () => {
  expect(readMoment('?t=soon&speed=7&driver=XXX&rival=', drivers, defaults)).toEqual(defaults)
  expect(readMoment('?t=-5', drivers, defaults)).toEqual(defaults)
  expect(readMoment('', drivers, defaults)).toEqual(defaults)
})

test('a driver is never compared with themselves', () => {
  expect(readMoment('?driver=NOR', drivers, defaults)).toMatchObject({ selected: 1, rival: 0 })
  expect(readMoment('?driver=RUS&rival=RUS', drivers, defaults)).toMatchObject({ selected: 2, rival: 1 })
})

test('the address picks the race, and old links still open the first one', () => {
  const ids = ['2024-british', '2024-canadian', '2023-las-vegas']
  const link = writeMoment('2023-las-vegas', { ...defaults }, drivers)
  expect(readRace(link, ids)).toBe('2023-las-vegas')
  expect(readRace('?t=300&driver=VER', ids)).toBe('2024-canadian')
  expect(readRace('?race=1950-monaco', ids)).toBe('2024-canadian')
  expect(readRace('', ['2024-british'])).toBe('2024-british')
})
