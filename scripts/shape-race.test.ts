import { expect, test } from 'vitest'
import type { RawLap } from './fetch-race.ts'
import { fillLapStarts } from './shape-race.ts'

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
