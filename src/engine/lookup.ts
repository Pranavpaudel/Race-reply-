import type { Driver, Period, Race, Stint } from '../data/types.ts'

/** Binary search: index of the last value at or before `target`, or -1 if there is none. */
export function lastAtOrBefore(sorted: readonly number[], target: number): number {
  let low = 0
  let high = sorted.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (sorted[middle]! <= target) low = middle + 1
    else high = middle
  }
  return low - 1
}

/** Driver indexes from first to last at a given time. */
export function orderAt(race: Race, time: number): number[] {
  const { times, rows } = race.order
  return rows[Math.max(0, lastAtOrBefore(times, time))]!
}

/** The lap a driver is on. On the grid this is lap 1. */
export function lapAt(driver: Driver, time: number): number {
  return Math.max(1, lastAtOrBefore(driver.lapStarts, time) + 1)
}

/** The race lap, which is the lap of whoever has completed the most. */
export function raceLapAt(race: Race, time: number): number {
  return Math.max(...race.drivers.map((driver) => lapAt(driver, time)))
}

// Gaps in seconds refresh every few seconds. An older one is no longer true, so it isn't shown.
export const STALE_GAP_SECONDS = 30

/** The source sends "leading" and "laps down" once and then stays quiet until they change. */
export const holdsUntilChanged = (gap: number | null): boolean => gap !== null && gap <= 0

export function gapAt(driver: Driver, time: number): number | null {
  const { times, values } = driver.gaps
  const index = lastAtOrBefore(times, time)
  if (index < 0) return null
  const gap = values[index]!
  const finished = driver.finishedAt !== null && time >= driver.finishedAt
  if (finished || holdsUntilChanged(gap)) return gap
  return time - times[index]! > STALE_GAP_SECONDS ? null : gap
}

export function stintAt(driver: Driver, time: number): Stint | null {
  const lap = lapAt(driver, time)
  // A stint counts completed laps, so on the lap a car retires the last stint has
  // already ended on paper. The car still has those tyres on.
  return driver.stints.findLast((stint) => lap >= stint.fromLap) ?? null
}

export function hasRetired(driver: Driver, time: number): boolean {
  return driver.retiredAt !== null && time >= driver.retiredAt
}

/** When the race goes on, if it is stopped at this moment. */
export function restartAfter(race: Race, time: number): number | null {
  return race.periods.find(({ kind, from, to }) => kind === 'red-flag' && time >= from && time < to)?.to ?? null
}

// When periods overlap, the one that affects the race most is shown.
const SEVERITY: Period['kind'][] = ['red-flag', 'safety-car', 'virtual-safety-car', 'yellow-flag']

export function periodAt(race: Race, time: number): Period['kind'] | null {
  const active = race.periods.filter((period) => time >= period.from && time < period.to)
  return SEVERITY.find((kind) => active.some((period) => period.kind === kind)) ?? null
}
