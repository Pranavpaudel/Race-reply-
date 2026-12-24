import type { Compound, PeriodKind } from '../data/types.ts'

/** Race time as h:mm:ss, counted from lights out. */
export function formatTime(seconds: number): string {
  const whole = Math.floor(Math.abs(seconds))
  const pad = (value: number) => String(value).padStart(2, '0')
  const sign = seconds <= -1 ? '-' : ''
  return `${sign}${Math.floor(whole / 3600)}:${pad(Math.floor(whole / 60) % 60)}:${pad(whole % 60)}`
}

export function formatGap(gap: number | null): string {
  if (gap === null) return '–'
  if (gap < 0) return `+${-gap} lap${gap === -1 ? '' : 's'}`
  return `+${gap.toFixed(3)}`
}

export const COMPOUND_NAME: Record<Compound, string> = {
  SOFT: 'Soft',
  MEDIUM: 'Medium',
  HARD: 'Hard',
  INTERMEDIATE: 'Intermediate',
  WET: 'Wet',
  UNKNOWN: 'Unknown tyre',
}

export const COMPOUND_LETTER: Record<Compound, string> = {
  SOFT: 'S',
  MEDIUM: 'M',
  HARD: 'H',
  INTERMEDIATE: 'I',
  WET: 'W',
  UNKNOWN: '?',
}

export const COMPOUND_COLOUR: Record<Compound, string> = {
  SOFT: 'var(--soft)',
  MEDIUM: 'var(--medium)',
  HARD: 'var(--hard)',
  INTERMEDIATE: 'var(--intermediate)',
  WET: 'var(--wet)',
  UNKNOWN: 'var(--unknown)',
}

export const PERIOD_NAME: Record<PeriodKind, string> = {
  'safety-car': 'Safety car',
  'virtual-safety-car': 'Virtual safety car',
  'red-flag': 'Red flag',
  'yellow-flag': 'Yellow flag',
}

/** For places too narrow for the full name. */
export const PERIOD_SHORT: Record<PeriodKind, string> = {
  'safety-car': 'SC',
  'virtual-safety-car': 'VSC',
  'red-flag': 'Red',
  'yellow-flag': 'Yellow',
}
