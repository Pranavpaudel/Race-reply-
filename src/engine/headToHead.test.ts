import { expect, test } from 'vitest'
import type { Driver } from '../data/types.ts'
import { headToHead, withoutSpikes } from './headToHead.ts'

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

test('gaps to different leaders are not mixed when the lead changes', () => {
  // At 20 the driver takes the lead. The rival's last gap is still to the old leader, 25 seconds up the road.
  const driver = withGaps([10, 20], [22, 0])
  const rival = withGaps([10, 18, 24, 28], [28, 28, 6, 6])
  const leads = headToHead(driver, rival, 0, [20]).map((point) => point.lead)
  expect(leads).toEqual([6, 6, 6])
})

test('one reading that jumps away and back is dropped', () => {
  expect(withoutSpikes({ times: [1, 2, 3, 4], values: [17.2, 39.1, 17.3, 17.3] })).toEqual({ times: [1, 3, 4], values: [17.2, 17.3, 17.3] })
})

test('a pit stop is not a spike', () => {
  const gaps = { times: [1, 2, 3, 4], values: [2, 24, 24.5, 24.6] }
  expect(withoutSpikes(gaps)).toEqual(gaps)
})
