/** Every time in these types is in seconds from the start of the recording. */

export type Compound = 'SOFT' | 'MEDIUM' | 'HARD' | 'INTERMEDIATE' | 'WET' | 'UNKNOWN'

export interface Stint {
  compound: Compound
  fromLap: number
  toLap: number
}

export interface PitStop {
  time: number
  lap: number
  /** Time spent in the pit lane. Null when the source has no figure. */
  duration: number | null
}

/**
 * Gap to the leader at a list of times. Zero or more is seconds, a negative
 * whole number is laps down (-1 is one lap), and null means the source had no value.
 */
export interface GapHistory {
  times: number[]
  values: (number | null)[]
}

export interface Driver {
  number: number
  code: string
  name: string
  team: string
  colour: string
  /** Start time of each lap: lapStarts[0] is lap 1. */
  lapStarts: number[]
  finishedAt: number | null
  retiredAt: number | null
  stints: Stint[]
  pitStops: PitStop[]
  gaps: GapHistory
}

export type PeriodKind = 'safety-car' | 'virtual-safety-car' | 'red-flag' | 'yellow-flag'

export interface Period {
  kind: PeriodKind
  from: number
  to: number
}

export interface Race {
  name: string
  year: number
  circuit: string
  duration: number
  /** When lap 1 starts. The recording begins a few seconds earlier, on the grid. */
  lightsOut: number
  totalLaps: number
  drivers: Driver[]
  /** Running order after each change. Rows hold indexes into `drivers`. */
  order: { times: number[]; rows: number[][] }
  periods: Period[]
  /** One lap of the circuit as [x, y] points, starting at the line. */
  track: [number, number][]
}

/** One line of public/races/index.json. */
export interface RaceEntry {
  /** The race's folder name, and its name in the page address. */
  id: string
  /** OpenF1's number for this race. */
  session: number
  name: string
  year: number
  circuit: string
  /** Download size. */
  bytes: number
  /** Which version of the build script made it. The first version left this out. */
  build?: number
}

/** Car positions on one shared clock. Car `c` at sample `i` is at index c * sampleCount + i. */
export interface Positions {
  carCount: number
  sampleCount: number
  stepMs: number
  x: Int16Array
  y: Int16Array
}
