import type { Positions } from './types.ts'

/*
 * File layout, little endian:
 *   0  uint32  magic number "RRP1"
 *   4  uint16  car count
 *   6  uint16  milliseconds between samples
 *   8  uint32  samples per car
 *   12 int16[] for each car: every x, then every y, each stored as the change
 *              from the sample before
 *
 * Cars move a little at a time, so the changes are small repeating numbers that
 * gzip shrinks far better than raw coordinates.
 */
const MAGIC = 0x31505252
const HEADER_BYTES = 12

/** Marks a sample the source has no data for. No track coordinate comes near it. */
export const MISSING = -32768

export function encodePositions(positions: Positions): ArrayBuffer {
  const { carCount, sampleCount, stepMs, x, y } = positions
  const buffer = new ArrayBuffer(HEADER_BYTES + carCount * sampleCount * 4)
  const header = new DataView(buffer)
  header.setUint32(0, MAGIC, true)
  header.setUint16(4, carCount, true)
  header.setUint16(6, stepMs, true)
  header.setUint32(8, sampleCount, true)

  // Typed arrays use the machine's byte order, which is little endian everywhere browsers run.
  const body = new Int16Array(buffer, HEADER_BYTES)
  let write = 0
  for (let car = 0; car < carCount; car++) {
    for (const axis of [x, y]) {
      let previous = 0
      for (let i = 0; i < sampleCount; i++) {
        const value = axis[car * sampleCount + i]!
        // A jump to or from MISSING can overflow 16 bits. It wraps here and wraps
        // back when decoding, so the original value still comes out.
        body[write++] = value - previous
        previous = value
      }
    }
  }
  return buffer
}

export function decodePositions(buffer: ArrayBuffer): Positions {
  if (buffer.byteLength < HEADER_BYTES) throw new Error('Position file is too short')
  const header = new DataView(buffer)
  if (header.getUint32(0, true) !== MAGIC) throw new Error('Not a position file')
  const carCount = header.getUint16(4, true)
  const stepMs = header.getUint16(6, true)
  const sampleCount = header.getUint32(8, true)
  if (buffer.byteLength !== HEADER_BYTES + carCount * sampleCount * 4) {
    throw new Error('Position file is incomplete')
  }

  const body = new Int16Array(buffer, HEADER_BYTES)
  const x = new Int16Array(carCount * sampleCount)
  const y = new Int16Array(carCount * sampleCount)
  let read = 0
  for (let car = 0; car < carCount; car++) {
    for (const axis of [x, y]) {
      let value = 0
      for (let i = 0; i < sampleCount; i++) {
        value = ((value + body[read++]!) << 16) >> 16
        axis[car * sampleCount + i] = value
      }
    }
  }
  return { carCount, sampleCount, stepMs, x, y }
}
