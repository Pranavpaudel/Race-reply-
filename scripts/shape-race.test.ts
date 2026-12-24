import { expect, test } from 'vitest'
import type { RawLap, RawRaceControl } from './fetch-race.ts'
import { buildPeriods, fillLapStarts, findLightsOut, spreadStints } from './shape-race.ts'

const secondsAt = (date: string) => Number(date)
const lap = (lap_number: number, start: number): RawLap => ({
  driver_number: 1, lap_number, date_start: String(start), lap_duration: 80, is_pit_out_lap: false,
})

test('complete laps keep their own times', () => {
  expect(fillLapStarts([lap(1, 10), lap(2, 95), lap(3, 175)], secondsAt)).toEqual([10, 95, 175])
})

test('a missing lap goes between its neighbours, so later laps keep their number', () => {
  expect(fillLapStarts([lap(1, 10), lap(3, 170), lap(4, 250)], secondsAt)).toEqual([10, 90, 170, 250])
})

test('a missing first lap starts at lights out', () => {
  expect(fillLapStarts([lap(2, 100), lap(3, 180)], secondsAt)).toEqual([10, 100, 180])
})

test('a car that never started has no laps', () => {
  expect(fillLapStarts([], secondsAt)).toEqual([])
})

const message = (date: number, category: string, text: string, flag: string | null = null, scope: string | null = null): RawRaceControl => ({
  date: new Date(date * 1000).toISOString(), category, flag, scope, sector: null, message: text,
})
const stoppedOnLapOne = [
  message(100, 'SessionStatus', 'SESSION STARTED'),
  message(157, 'Flag', 'RED FLAG', 'RED', 'Track'),
  message(2000, 'Flag', 'TRACK CLEAR', 'CLEAR', 'Track'),
  message(2500, 'SessionStatus', 'SESSION STARTED'),
]
const lapOneAt = (seconds: number) => [{ ...lap(1, 0), date_start: new Date(seconds * 1000).toISOString() }]

test('a race stopped on lap 1 begins at the first start, not the restart', () => {
  expect(findLightsOut(lapOneAt(2500), stoppedOnLapOne)).toBe(100_000)
})

test('a race stopped later keeps the start its laps give', () => {
  const later = [message(100, 'SessionStatus', 'SESSION STARTED'), message(900, 'Flag', 'RED FLAG', 'RED', 'Track')]
  expect(findLightsOut(lapOneAt(101), later)).toBe(101_000)
})

test('a red flag lasts until the restart, not until the track is clear', () => {
  const periods = buildPeriods(stoppedOnLapOne, (date) => Date.parse(date) / 1000, 5000)
  expect(periods).toEqual([{ kind: 'red-flag', from: 157, to: 2500 }])
})

test('tyres changed during a stop on lap 1 begin on lap 2', () => {
  const stint = (stint_number: number, lap_start: number, lap_end: number) =>
    ({ driver_number: 1, stint_number, lap_start, lap_end, compound: 'HARD', tyre_age_at_start: 0 })
  expect(spreadStints([stint(1, 1, 0), stint(2, 1, 51), stint(3, 52, 78)]).map((one) => [one.lap_start, one.lap_end])).toEqual([[1, 1], [2, 51], [52, 78]])
})
