import { expect, test } from 'vitest'
import { MISSING } from '../data/binary.ts'
import { positionAt } from './interpolate.ts'

// Two cars, four samples each, one every 500 ms.
const positions = {
  carCount: 2,
  sampleCount: 4,
  stepMs: 500,
  x: Int16Array.of(0, 100, MISSING, 300, 10, 20, 30, 40),
  y: Int16Array.of(0, -50, MISSING, 90, 1, 2, 3, 4),
}
const at = (car: number, time: number) => {
  const out = { x: NaN, y: NaN }
  return positionAt(positions, car, time, out) ? out : null
}

test('returns the sample itself when the time lands on it', () => {
  expect(at(0, 0.5)).toEqual({ x: 100, y: -50 })
  expect(at(1, 1.5)).toEqual({ x: 40, y: 4 })
})

test('moves in a straight line between samples', () => {
  expect(at(0, 0.25)).toEqual({ x: 50, y: -25 })
  expect(at(1, 0.75)).toEqual({ x: 25, y: 2.5 })
})

test('reports a gap instead of guessing across it', () => {
  expect(at(0, 0.6)).toBeNull()
  expect(at(0, 1)).toBeNull()
  expect(at(0, 1.2)).toBeNull()
  expect(at(0, 1.5)).toEqual({ x: 300, y: 90 })
})

test('has no position outside the recording, and never reads the next car', () => {
  expect(at(0, -0.1)).toBeNull()
  expect(at(0, 1.6)).toBeNull()
})
