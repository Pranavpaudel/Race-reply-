import { expect, test } from 'vitest'
import { decodePositions, encodePositions, MISSING } from './binary.ts'

const sample = {
  carCount: 2,
  sampleCount: 4,
  stepMs: 250,
  x: Int16Array.of(100, 110, MISSING, 130, -20000, 32767, -32767, 0),
  y: Int16Array.of(-5, -6, MISSING, 9, 1, 2, 3, 4),
}

test('decoding returns exactly what was encoded, including gaps and extreme values', () => {
  expect(decodePositions(encodePositions(sample))).toEqual(sample)
})

test('rejects files that are not position files or were cut short', () => {
  const buffer = encodePositions(sample)
  expect(() => decodePositions(new ArrayBuffer(4))).toThrow('too short')
  expect(() => decodePositions(new ArrayBuffer(64))).toThrow('Not a position file')
  expect(() => decodePositions(buffer.slice(0, -2))).toThrow('incomplete')
})
