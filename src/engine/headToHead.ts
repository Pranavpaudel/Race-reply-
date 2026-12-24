import type { Driver, GapHistory } from '../data/types.ts'
import { holdsUntilChanged, lastAtOrBefore, STALE_GAP_SECONDS } from './lookup.ts'

export interface GapPoint {
  time: number
  /** Seconds the driver is ahead of the rival. Negative means behind. Null is a gap in the data. */
  lead: number | null
}

function secondsBehindLeader(gaps: GapHistory, time: number): number | null {
  const index = lastAtOrBefore(gaps.times, time)
  if (index < 0) return null
  const before = gaps.values[index]!
  if (before === null || before < 0) return null
  // A leader's gap stays exactly zero until the next reading.
  if (gaps.times[index] === time || holdsUntilChanged(before)) return before
  const after = gaps.values[index + 1]
  // Laps down can't be turned into seconds, so there is nothing to compare.
  if (after === undefined || after === null || after < 0) return null
  const span = gaps.times[index + 1]! - gaps.times[index]!
  if (span > STALE_GAP_SECONDS) return null
  return before + ((after - before) * (time - gaps.times[index]!)) / span
}

/** The gap between two drivers across the race, from each one's gap to the leader. */
export function headToHead(driver: Driver, rival: Driver, lightsOut: number): GapPoint[] {
  const end = Math.min(driver.retiredAt ?? Infinity, rival.retiredAt ?? Infinity)
  // The leader's readings are sparse, so the line uses the moments of both drivers.
  const times = [...new Set([...driver.gaps.times, ...rival.gaps.times])]
    .filter((time) => time >= lightsOut && time <= end)
    .sort((a, b) => a - b)
  return times.map((time) => {
    const own = secondsBehindLeader(driver.gaps, time)
    const other = secondsBehindLeader(rival.gaps, time)
    return { time, lead: own === null || other === null ? null : other - own }
  })
}
