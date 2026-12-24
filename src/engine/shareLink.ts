import type { Driver } from '../data/types.ts'
import { SPEEDS, type Speed } from './clock.ts'

const FIRST_RACE = '2024-canadian'

export interface SharedMoment {
  time: number
  speed: Speed
  /** Indexes into the race's drivers. */
  selected: number
  rival: number
}

/** Reads a moment from the page address. Anything missing or invalid keeps its default. */
export function readMoment(search: string, drivers: Driver[], defaults: SharedMoment): SharedMoment {
  const params = new URLSearchParams(search)
  const time = Number(params.get('t') ?? NaN)
  const speed = SPEEDS.find((option) => String(option) === params.get('speed'))
  const driver = (key: string) => drivers.findIndex((entry) => entry.code === params.get(key)?.toUpperCase())

  const moment = { ...defaults }
  if (Number.isFinite(time) && time >= 0) moment.time = time
  if (speed) moment.speed = speed
  if (driver('driver') >= 0) moment.selected = driver('driver')
  if (driver('rival') >= 0) moment.rival = driver('rival')
  // Comparing a driver with themselves says nothing, so fall back to another one.
  if (moment.rival === moment.selected) {
    moment.rival = [defaults.rival, defaults.selected].find((index) => index !== moment.selected)!
  }
  return moment
}

/** The race named in the address. Links from before there was a choice open the first one. */
export function readRace(search: string, ids: string[]): string {
  const wanted = new URLSearchParams(search).get('race')
  return [wanted, FIRST_RACE].find((id) => id !== null && ids.includes(id)) ?? ids[0]!
}

export function writeMoment(raceId: string, moment: SharedMoment, drivers: Driver[]): string {
  const params = new URLSearchParams({
    race: raceId,
    t: String(Math.round(moment.time)),
    speed: String(moment.speed),
    driver: drivers[moment.selected]!.code,
    rival: drivers[moment.rival]!.code,
  })
  return `?${params}`
}
