import { expect, test } from 'vitest'
import type { Driver } from '../data/types.ts'
import { headToHead } from './headToHead.ts'

const withGaps = (times: number[], values: (number | null)[], retiredAt: number | null = null) =>
  ({ gaps: { times, values }, retiredAt }) as Driver

test('the lead is the difference between both gaps at the same moment', () => {
  const driver = withGaps([10, 20, 30], [2, 2, 6])
  const rival = withGaps([10, 14, 30], [5, 5, 1])
  expect(headToHead(driver, rival, 0)).toEqual([
    { time: 10, lead: 3 },
    { time: 14, lead: 3 },
    { time: 20, lead: 1.5 },
    { time: 30, lead: -5 },
  ])
})

test('a leader with few readings still has a gap to compare', () => {
  const driver = withGaps([10, 200], [0, 0])
  const rival = withGaps([100, 104], [4, 5])
  expect(headToHead(driver, rival, 50)).toContainEqual({ time: 100, lead: 4 })
})

test('the line breaks when a driver is lapped, has no data, or has retired', () => {
  const driver = withGaps([10, 14, 18, 22, 26], [1, 1, 1, 1, 1], 24)
  const rival = withGaps([10, 14, 18, 22, 26], [2, 2, -1, null, 4])
  expect(headToHead(driver, rival, 10).map((point) => point.lead)).toEqual([1, 1, null, null])
})
