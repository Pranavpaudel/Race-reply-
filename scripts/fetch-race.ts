import { join } from 'node:path'
import { fetchRows } from './openf1.ts'
import { findLightsOut } from './shape-race.ts'

// Only the OpenF1 fields the build reads.
export interface RawSession { session_key: number; country_name: string; location: string; meeting_key: number; circuit_short_name: string; year: number; session_name: string; date_start: string; date_end: string; is_cancelled?: boolean }
export interface RawMeeting { meeting_name: string }
export interface RawDriver { driver_number: number; name_acronym: string; full_name: string; team_name: string; team_colour: string | null }
export interface RawLap { driver_number: number; lap_number: number; date_start: string | null; lap_duration: number | null; is_pit_out_lap: boolean }
export interface RawPosition { date: string; driver_number: number; position: number }
export interface RawInterval { date: string; driver_number: number; gap_to_leader: number | string | null }
export interface RawStint { driver_number: number; stint_number: number; lap_start: number; lap_end: number; compound: string | null; tyre_age_at_start: number | null }
export interface RawPit { date: string; driver_number: number; lap_number: number; pit_duration: number | null }
export interface RawRaceControl { date: string; category: string; flag: string | null; scope: string | null; sector: number | null; message: string }
export interface RawLocation { date: string; x: number; y: number }

export interface RawRace {
  session: RawSession
  meeting: RawMeeting
  drivers: RawDriver[]
  laps: RawLap[]
  positions: RawPosition[]
  intervals: RawInterval[]
  stints: RawStint[]
  pits: RawPit[]
  raceControl: RawRaceControl[]
  locations: Map<number, RawLocation[]>
}

const LOCATION_WINDOW_MS = 15 * 60_000
const MARGIN_MS = 60_000

export async function fetchRace(sessionKey: number): Promise<RawRace> {
  const cacheDir = join('.cache', String(sessionKey))
  const bySession = `session_key=${sessionKey}`
  const get = <Row>(endpoint: string, query = bySession) => {
    console.log(`Reading ${endpoint}`)
    return fetchRows<Row>(cacheDir, endpoint, query)
  }

  // One after another on purpose: the API is free and rate limited.
  const [session] = await get<RawSession>('sessions')
  if (!session) throw new Error(`Session ${sessionKey} does not exist`)
  if (session.session_name !== 'Race') throw new Error(`Session ${sessionKey} is "${session.session_name}", not a race`)
  const [meeting] = await get<RawMeeting>('meetings', `meeting_key=${session.meeting_key}`)
  if (!meeting) throw new Error(`Meeting ${session.meeting_key} does not exist`)
  const drivers = await get<RawDriver>('drivers')
  const laps = await get<RawLap>('laps')
  const positions = await get<RawPosition>('position')
  const intervals = await get<RawInterval>('intervals')
  const stints = await get<RawStint>('stints')
  const pits = await get<RawPit>('pit')
  const raceControl = await get<RawRaceControl>('race_control')

  const lapTimes = laps
    .filter((lap) => lap.date_start !== null)
    .map((lap) => ({ start: Date.parse(lap.date_start!), length: (lap.lap_duration ?? 0) * 1000 }))
  if (lapTimes.length === 0) throw new Error('This race has no timed laps')
  const from = findLightsOut(laps, raceControl) - MARGIN_MS
  const to = Math.max(...lapTimes.map((lap) => lap.start + lap.length)) + MARGIN_MS

  const locations = new Map<number, RawLocation[]>()
  for (const driver of drivers) {
    const rows: RawLocation[] = []
    for (let start = from; start < to; start += LOCATION_WINDOW_MS) {
      const end = Math.min(start + LOCATION_WINDOW_MS, to)
      const query = `${bySession}&driver_number=${driver.driver_number}&date>=${new Date(start).toISOString()}&date<${new Date(end).toISOString()}`
      rows.push(...(await fetchRows<RawLocation>(cacheDir, 'location', query)))
    }
    console.log(`Read location for ${driver.name_acronym}: ${rows.length} samples`)
    locations.set(driver.driver_number, rows)
  }

  return { session, meeting, drivers, laps, positions, intervals, stints, pits, raceControl, locations }
}
