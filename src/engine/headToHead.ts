import type { Driver, GapHistory, Race } from '../data/types.ts'
import { holdsUntilChanged, lastAtOrBefore, STALE_GAP_SECONDS } from './lookup.ts'

export interface GapPoint {
  time: number
  /** Seconds the driver is ahead of the rival. Negative means behind. Null is a gap in the data. */
  lead: number | null
}

// A reading this far from the ones on both sides, which agree with each other, is a mistake.
const SPIKE_SECONDS = 5

/** When the lead changed hands, from the start of the race. */
export function leaderChanges({ order }: Pick<Race, 'order'>): number[] {
  return order.times.filter((_, index) => index > 0 && order.rows[index]![0] !== order.rows[index - 1]![0])
}

/** Takes out single readings that jump away and straight back. */
export function withoutSpikes({ times, values }: GapHistory): GapHistory {
  const isSpike = (index: number) => {
    const [before, value, after] = [values[index - 1], values[index], values[index + 1]]
    if (before == null || value == null || after == null || before < 0 || value <= 0 || after < 0) return false
    return Math.min(Math.abs(value - before), Math.abs(value - after)) > SPIKE_SECONDS && Math.abs(after - before) < SPIKE_SECONDS / 2
  }
  const kept = times.map((_, index) => index).filter((index) => !isSpike(index))
  return { times: kept.map((index) => times[index]!), values: kept.map((index) => values[index]!) }
}

/** Undefined means the reading beside this moment was measured to a different leader. */
function secondsBehindLeader(gaps: GapHistory, time: number, changes: number[]): number | null | undefined {
  const sameLeader = (other: number) => lastAtOrBefore(changes, other) === lastAtOrBefore(changes, time)
  const index = lastAtOrBefore(gaps.times, time)
  if (index < 0) return null
  const before = gaps.values[index]!
  if (before === null || before < 0) return null
  if (!sameLeader(gaps.times[index]!)) return undefined
  // A leader's gap stays exactly zero until the next reading.
  if (gaps.times[index] === time || holdsUntilChanged(before)) return before
  const after = gaps.values[index + 1]
  // Laps down can't be turned into seconds, so there is nothing to compare.
  if (after === undefined || after === null || after < 0) return null
  if (!sameLeader(gaps.times[index + 1]!)) return undefined
  const span = gaps.times[index + 1]! - gaps.times[index]!
  if (span > STALE_GAP_SECONDS) return null
  return before + ((after - before) * (time - gaps.times[index]!)) / span
}

/**
 * The gap between two drivers across the race, from each one's gap to the leader.
 * Two gaps can only be compared when both were measured to the same leader, so
 * the few seconds around a change of leader are left out.
 */
export function headToHead(driver: Driver, rival: Driver, lightsOut: number, changes: number[] = []): GapPoint[] {
  const end = Math.min(driver.retiredAt ?? Infinity, rival.retiredAt ?? Infinity)
  const own = withoutSpikes(driver.gaps)
  const other = withoutSpikes(rival.gaps)
  // The leader's readings are sparse, so the line uses the moments of both drivers.
  const times = [...new Set([...own.times, ...other.times])]
    .filter((time) => time >= lightsOut && time <= end)
    .sort((a, b) => a - b)
  return times.flatMap((time) => {
    const ownGap = secondsBehindLeader(own, time, changes)
    const otherGap = secondsBehindLeader(other, time, changes)
    if (ownGap === undefined || otherGap === undefined) return []
    return { time, lead: ownGap === null || otherGap === null ? null : otherGap - ownGap }
  })
}
