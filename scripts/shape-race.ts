import { MISSING } from '../src/data/binary.ts'
import type { Compound, Driver, Period, PeriodKind, Positions, Race } from '../src/data/types.ts'
import type { RawLap, RawLocation, RawRace, RawRaceControl, RawStint } from './fetch-race.ts'

const STEP_MS = 250
const SECONDS_BEFORE_START = 10
const SECONDS_AFTER_FINISH = 20
// Positions are joined across a hole up to this long. Anything longer stays a gap.
const LONGEST_JOIN_MS = 2500
// Coordinates are in tenths of a metre. A car that stays this close to one spot
// for this long on its last lap has stopped for good.
const STOPPED_DISTANCE = 50
const STOPPED_SECONDS = 20

const COMPOUNDS: readonly string[] = ['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET']
const round = (value: number, places: number) => Number(value.toFixed(places))

export function shapeRace(raw: RawRace): { race: Race; positions: Positions } {
  const lapsOf = (number: number) =>
    raw.laps
      .filter((lap) => lap.driver_number === number && lap.date_start !== null)
      .map((lap) => (lap.lap_number === 1 ? { ...lap, date_start: new Date(lightsOutMs).toISOString() } : lap))
      .sort((a, b) => a.lap_number - b.lap_number)

  const lightsOutMs = findLightsOut(raw.laps, raw.raceControl)
  const originMs = lightsOutMs - SECONDS_BEFORE_START * 1000
  const secondsAt = (date: string) => round((Date.parse(date) - originMs) / 1000, 2)

  const lastFinish = Math.max(
    ...raw.laps
      .filter((lap) => lap.date_start !== null && lap.lap_duration !== null)
      .map((lap) => secondsAt(lap.date_start!) + lap.lap_duration!),
  )
  const duration = Math.ceil(lastFinish + SECONDS_AFTER_FINISH)
  const inRace = (time: number) => time >= 0 && time <= duration

  const positions = resample(
    raw.drivers.map((driver) => raw.locations.get(driver.driver_number) ?? []),
    originMs,
    duration,
  )

  const drivers = raw.drivers.map((source, car): Driver => {
    const own = <Row extends { driver_number: number }>(rows: Row[]) =>
      rows.filter((row) => row.driver_number === source.driver_number)
    const laps = lapsOf(source.driver_number)
    const lapStarts = fillLapStarts(laps, secondsAt)
    const lastLap = laps.at(-1)
    const finished = lastLap?.lap_duration != null
    const gaps = own(raw.intervals)
      .map((row) => ({ time: secondsAt(row.date), value: parseGap(row.gap_to_leader) }))
      .filter((gap) => inRace(gap.time))
      .sort((a, b) => a.time - b.time)

    return {
      number: source.driver_number,
      code: source.name_acronym,
      name: titleCase(source.full_name),
      team: source.team_name,
      colour: `#${source.team_colour ?? '9AA4B2'}`.toLowerCase(),
      lapStarts,
      finishedAt: finished ? round(lapStarts.at(-1)! + lastLap.lap_duration!, 2) : null,
      retiredAt: finished ? null : findStop(positions, car, lapStarts.at(-1) ?? 0),
      stints: spreadStints(own(raw.stints))
        .map((stint) => ({
          compound: (COMPOUNDS.includes(stint.compound ?? '') ? stint.compound : 'UNKNOWN') as Compound,
          fromLap: stint.lap_start,
          toLap: stint.lap_end,
        })),
      pitStops: own(raw.pits)
        .map((pit) => ({ time: secondsAt(pit.date), lap: pit.lap_number, duration: pit.pit_duration }))
        .filter((pit) => inRace(pit.time)),
      gaps: { times: gaps.map((gap) => gap.time), values: gaps.map((gap) => gap.value) },
    }
  })

  const race: Race = {
    name: raw.meeting.meeting_name,
    year: raw.session.year,
    circuit: raw.session.circuit_short_name,
    duration,
    lightsOut: SECONDS_BEFORE_START,
    totalLaps: Math.max(...raw.laps.map((lap) => lap.lap_number)),
    drivers,
    order: buildOrder(raw, secondsAt, duration),
    periods: buildPeriods(raw.raceControl, secondsAt, duration),
    track: buildTrack(raw),
  }
  return { race, positions }
}

const isStart = (row: RawRaceControl) => row.category === 'SessionStatus' && row.message === 'SESSION STARTED'

/**
 * When the race began. After a red flag on lap 1 the source gives the restart as
 * the start of lap 1, so race control's first start counts when a red flag followed it.
 */
export function findLightsOut(laps: RawLap[], raceControl: RawRaceControl[]): number {
  const lapOne = Math.min(
    ...laps.filter((lap) => lap.lap_number === 1 && lap.date_start).map((lap) => Date.parse(lap.date_start!)),
  )
  const started = Math.min(...raceControl.filter(isStart).map((row) => Date.parse(row.date)))
  const wasStopped = raceControl.some((row) => {
    const time = Date.parse(row.date)
    return row.flag === 'RED' && time > started && time < lapOne
  })
  return wasStopped ? started : lapOne
}

/**
 * In order. Tyres changed while lap 1 was stopped are listed as a stint that ends
 * before it begins. It gets lap 1, and the new tyres begin on lap 2.
 */
export function spreadStints(stints: RawStint[]): RawStint[] {
  const sorted = [...stints].sort((a, b) => a.stint_number - b.stint_number)
  return sorted.map((stint, index) => {
    const before = sorted[index - 1]
    const wasEmpty = before !== undefined && before.lap_end < before.lap_start && before.lap_start === stint.lap_start
    return {
      ...stint,
      lap_start: wasEmpty ? stint.lap_start + 1 : stint.lap_start,
      lap_end: Math.max(stint.lap_start, stint.lap_end),
    }
  })
}

/** Puts every car on the same clock, so one index means the same moment for all of them. */
function resample(cars: RawLocation[][], originMs: number, duration: number): Positions {
  const sampleCount = Math.floor((duration * 1000) / STEP_MS) + 1
  const x = new Int16Array(cars.length * sampleCount).fill(MISSING)
  const y = new Int16Array(cars.length * sampleCount).fill(MISSING)

  cars.forEach((rows, car) => {
    const samples = rows
      // The source uses exactly 0,0 when it has no position for a car.
      .filter((row) => row.x !== 0 || row.y !== 0)
      .map((row) => ({ time: Date.parse(row.date) - originMs, x: row.x, y: row.y }))
      .sort((a, b) => a.time - b.time)
    let next = 0
    for (let i = 0; i < sampleCount; i++) {
      const time = i * STEP_MS
      while (next < samples.length && samples[next]!.time < time) next++
      const after = samples[next]
      if (!after) break
      const before = after.time === time ? after : samples[next - 1]
      if (!before || after.time - before.time > LONGEST_JOIN_MS) continue
      const fraction = after === before ? 0 : (time - before.time) / (after.time - before.time)
      x[car * sampleCount + i] = Math.round(before.x + (after.x - before.x) * fraction)
      y[car * sampleCount + i] = Math.round(before.y + (after.y - before.y) * fraction)
    }
  })
  return { carCount: cars.length, sampleCount, stepMs: STEP_MS, x, y }
}

/**
 * Start time of every lap a car drove. Lookups treat entry n as lap n + 1, so a
 * lap the source has no time for is placed evenly between its neighbours.
 */
export function fillLapStarts(laps: RawLap[], secondsAt: (date: string) => number): number[] {
  const starts: number[] = []
  for (const lap of laps) {
    const time = secondsAt(lap.date_start!)
    const from = starts.at(-1) ?? SECONDS_BEFORE_START
    const known = starts.length
    const missing = lap.lap_number - 1 - known
    // With nothing before it, the first missing lap started at lights out.
    for (let i = 0; i < missing; i++) {
      const fraction = known === 0 ? i / missing : (i + 1) / (missing + 1)
      starts.push(round(from + (time - from) * fraction, 2))
    }
    starts.push(time)
  }
  return starts
}

/** When a car that never finished its last lap came to rest, or when its data ran out. */
function findStop(positions: Positions, car: number, lastLapStart: number): number {
  const { sampleCount, stepMs, x, y } = positions
  const offset = car * sampleCount
  const needed = (STOPPED_SECONDS * 1000) / stepMs
  let restingSince = Math.ceil((lastLapStart * 1000) / stepMs)
  for (let i = restingSince; i < sampleCount; i++) {
    if (x[offset + i] === MISSING) return (i * stepMs) / 1000
    const moved = Math.hypot(x[offset + i]! - x[offset + restingSince]!, y[offset + i]! - y[offset + restingSince]!)
    if (moved > STOPPED_DISTANCE) restingSince = i
    else if (i - restingSince >= needed) break
  }
  return (restingSince * stepMs) / 1000
}

function parseGap(gap: number | string | null): number | null {
  if (gap === null) return null
  if (typeof gap === 'number') return round(gap, 3)
  const laps = /^\+(\d+) LAPS?$/.exec(gap)
  return laps ? -Number(laps[1]) : null
}

function buildOrder(raw: RawRace, secondsAt: (date: string) => number, duration: number): Race['order'] {
  const indexOf = new Map(raw.drivers.map((driver, index) => [driver.driver_number, index]))
  const place = new Map<number, { position: number; since: number }>()
  const byTime = new Map<number, number[]>()

  const changes = raw.positions
    .map((row) => ({ time: Math.max(0, secondsAt(row.date)), driver: indexOf.get(row.driver_number), position: row.position }))
    .sort((a, b) => a.time - b.time)
  changes.forEach((change, since) => {
    if (change.driver === undefined || change.time > duration) return
    place.set(change.driver, { position: change.position, since })
    // During a pass two cars can briefly claim one position. The latest claim goes first.
    byTime.set(
      change.time,
      [...place].sort(([, a], [, b]) => a.position - b.position || b.since - a.since).map(([driver]) => driver),
    )
  })
  // A car that never started has no position. It goes last, so every row still lists every car.
  const rows = [...byTime.values()].map((row) => [
    ...row,
    ...raw.drivers.map((_, index) => index).filter((index) => !row.includes(index)),
  ])
  const times = [...byTime.keys()]
  if (times.length === 0) throw new Error('This race has no running order')
  // Lookups expect an order from the very first moment.
  times[0] = 0
  return { times, rows }
}

/** Turns race control's "started" and "cleared" messages into periods with two ends. */
export function buildPeriods(messages: RawRaceControl[], secondsAt: (date: string) => number, duration: number): Period[] {
  const open = new Map<string, { kind: PeriodKind; from: number }>()
  const periods: Period[] = []
  const start = (key: string, kind: PeriodKind, from: number) => {
    if (!open.has(key)) open.set(key, { kind, from })
  }
  const end = (key: string, to: number) => {
    const period = open.get(key)
    if (period) periods.push({ ...period, to })
    open.delete(key)
  }

  const rows = [...messages].sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
  for (const [index, row] of rows.entries()) {
    const time = secondsAt(row.date)
    // The track is cleared long before a stopped race goes on, so the restart ends a red flag.
    const willRestart = rows.slice(index + 1).some(isStart)
    if (isStart(row)) end('red', time)
    if (row.category === 'SafetyCar') {
      const virtual = row.message.includes('VIRTUAL') || row.message.includes('VSC')
      const key = virtual ? 'vsc' : 'sc'
      if (row.message.includes('DEPLOYED')) start(key, virtual ? 'virtual-safety-car' : 'safety-car', time)
    }
    if (row.flag === 'RED') {
      end('sc', time)
      end('vsc', time)
      start('red', 'red-flag', time)
    }
    if (row.flag === 'GREEN' && !willRestart) end('red', time)
    if (row.flag === 'YELLOW' || row.flag === 'DOUBLE YELLOW') start(`sector ${row.sector}`, 'yellow-flag', time)
    if (row.flag === 'CLEAR' && row.scope === 'Sector') end(`sector ${row.sector}`, time)
    // "Safety car in this lap" is only a warning. Racing resumes when the track is clear.
    if ((row.flag === 'CLEAR' && row.scope === 'Track') || row.flag === 'CHEQUERED') {
      for (const key of [...open.keys()]) if (key !== 'red' || !willRestart) end(key, time)
    }
  }
  for (const key of [...open.keys()]) end(key, duration)
  return periods
    .map((period) => ({ ...period, from: Math.max(0, period.from), to: Math.min(duration, period.to) }))
    .filter((period) => period.to > period.from)
    .sort((a, b) => a.from - b.from)
}

/** Traces the circuit from the fastest lap that didn't touch the pit lane. */
function buildTrack(raw: RawRace): Race['track'] {
  const touchesPits = (lap: RawLap) =>
    lap.is_pit_out_lap ||
    lap.lap_number === 1 ||
    raw.pits.some((pit) => pit.driver_number === lap.driver_number && Math.abs(pit.lap_number - lap.lap_number) <= 1)
  const clean = raw.laps
    .filter((lap) => lap.lap_duration !== null && lap.date_start !== null && !touchesPits(lap))
    .sort((a, b) => a.lap_duration! - b.lap_duration!)[0]
  if (!clean) throw new Error('No clean lap to draw the track from')

  const start = Date.parse(clean.date_start!)
  const end = start + clean.lap_duration! * 1000
  return (raw.locations.get(clean.driver_number) ?? [])
    .map((row) => ({ ...row, time: Date.parse(row.date) }))
    .filter((row) => row.time >= start && row.time <= end)
    .sort((a, b) => a.time - b.time)
    .map((row) => [row.x, row.y])
}

const titleCase = (name: string) => name.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (start) => start.toUpperCase())
