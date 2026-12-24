import { MISSING } from '../data/binary.ts'
import type { Positions } from '../data/types.ts'

export interface Point {
  x: number
  y: number
}

/**
 * Writes a car's position at `time` seconds into `out`. Returns false when the
 * data has a gap there. Samples are evenly spaced, so the time gives the index
 * directly. `out` is reused so that drawing a frame allocates nothing.
 */
export function positionAt(positions: Positions, car: number, time: number, out: Point): boolean {
  const { sampleCount, stepMs, x, y } = positions
  const exact = (time * 1000) / stepMs
  if (exact < 0 || exact > sampleCount - 1) return false

  const index = Math.floor(exact)
  const fraction = exact - index
  const a = car * sampleCount + index
  if (x[a] === MISSING) return false
  if (fraction === 0) {
    out.x = x[a]!
    out.y = y[a]!
    return true
  }
  const b = a + 1
  if (x[b] === MISSING) return false
  out.x = x[a]! + (x[b]! - x[a]!) * fraction
  out.y = y[a]! + (y[b]! - y[a]!) * fraction
  return true
}
