import { expect, test } from 'vitest'
import type { Driver, Race } from '../data/types.ts'
import { gapAt, hasRetired, lapAt, lastAtOrBefore, orderAt, periodAt, stintAt } from './lookup.ts'

const driver: Driver = {
  number: 1,
  code: 'AAA',
  name: 'A',
  team: 'T',
  colour: '#fff',
  lapStarts: [10, 100, 190],
  finishedAt: null,
  retiredAt: 250,
  stints: [
    { compound: 'SOFT', fromLap: 1, toLap: 2 },
    { compound: 'HARD', fromLap: 3, toLap: 3 },
  ],
  pitStops: [],
  gaps: { times: [10, 14, 18], values: [0, 1.5, null] },
}
const race: Race = {
  name: '',
  year: 2024,
  circuit: '',
  duration: 300,
  lightsOut: 10,
  totalLaps: 3,
  drivers: [driver],
  order: { times: [0, 50, 120], rows: [[0, 1, 2], [1, 0, 2], [2, 1, 0]] },
  periods: [
    { kind: 'yellow-flag', from: 20, to: 60 },
    { kind: 'safety-car', from: 40, to: 80 },
  ],
  track: [],
}

test('binary search agrees with a plain scan', () => {
  const sorted = [1, 3, 3, 7, 20]
  for (let target = 0; target <= 21; target += 0.5) {
    expect(lastAtOrBefore(sorted, target)).toBe(sorted.findLastIndex((value) => value <= target))
  }
  expect(lastAtOrBefore([], 5)).toBe(-1)
})

test('running order changes at the moment of the pass', () => {
  expect(orderAt(race, 0)).toEqual([0, 1, 2])
  expect(orderAt(race, 49.9)).toEqual([0, 1, 2])
  expect(orderAt(race, 50)).toEqual([1, 0, 2])
  expect(orderAt(race, 299)).toEqual([2, 1, 0])
})

test('lap, tyre and retirement follow the time', () => {
  expect([0, 10, 99, 100, 200].map((time) => lapAt(driver, time))).toEqual([1, 1, 1, 2, 3])
  expect(stintAt(driver, 150)?.compound).toBe('SOFT')
  expect(stintAt(driver, 190)?.compound).toBe('HARD')
  const unfinishedLap = { ...driver, lapStarts: [10, 100, 190, 240] }
  expect(stintAt(unfinishedLap, 245)?.compound).toBe('HARD')
  expect(hasRetired(driver, 249)).toBe(false)
  expect(hasRetired(driver, 250)).toBe(true)
})

test('a missing or outdated gap is null, not the last known number', () => {
  expect(gapAt(driver, 5)).toBeNull()
  expect(gapAt(driver, 15)).toBe(1.5)
  expect(gapAt(driver, 19)).toBeNull()
  expect(gapAt({ ...driver, gaps: { times: [10], values: [2] } }, 100)).toBeNull()
})

test('leading and laps down stay true until the source says otherwise', () => {
  expect(gapAt({ ...driver, gaps: { times: [10], values: [0] } }, 100)).toBe(0)
  expect(gapAt({ ...driver, gaps: { times: [10], values: [-1] } }, 100)).toBe(-1)
})

test('a safety car outranks a yellow flag', () => {
  expect([10, 30, 50, 70, 80].map((time) => periodAt(race, time))).toEqual([
    null, 'yellow-flag', 'safety-car', 'safety-car', null,
  ])
})
