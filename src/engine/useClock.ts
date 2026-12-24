import { useSyncExternalStore } from 'react'
import type { RaceClock, Speed } from './clock.ts'

/** The moment on screen, updated about four times a second. */
export function useViewTime(clock: RaceClock): number {
  return useSyncExternalStore(clock.subscribe, () => clock.publishedTime)
}

/**
 * A value worked out from the moment on screen. The component re-renders only
 * when the result differs, so `read` has to return a primitive or a stable object.
 */
export function useAtViewTime<Value>(clock: RaceClock, read: (time: number) => Value): Value {
  return useSyncExternalStore(clock.subscribe, () => read(clock.publishedTime))
}

export function usePlaying(clock: RaceClock): boolean {
  return useSyncExternalStore(clock.subscribe, () => clock.playing)
}

export function useSpeed(clock: RaceClock): Speed {
  return useSyncExternalStore(clock.subscribe, () => clock.speed)
}
