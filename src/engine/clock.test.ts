import { expect, test, vi } from 'vitest'
import { RaceClock } from './clock.ts'

test('stands still until played, then moves at the chosen speed', () => {
  const clock = new RaceClock(1000)
  clock.tick(0)
  clock.tick(100)
  expect(clock.time).toBe(0)
  clock.play()
  clock.tick(200)
  expect(clock.time).toBeCloseTo(0.1)
  clock.setSpeed(60)
  clock.tick(300)
  expect(clock.time).toBeCloseTo(6.1)
})

test('does not leap forward after a long stall', () => {
  const clock = new RaceClock(1000)
  clock.play()
  clock.tick(0)
  clock.tick(60_000)
  expect(clock.time).toBeCloseTo(0.25)
})

test('stops at the end, and playing again starts over', () => {
  const clock = new RaceClock(10)
  clock.seek(9.95)
  clock.play()
  clock.tick(0)
  clock.tick(100)
  expect(clock.time).toBe(10)
  expect(clock.playing).toBe(false)
  clock.play()
  expect(clock.time).toBe(0)
})

test('keeps seeks inside the race', () => {
  const clock = new RaceClock(10)
  clock.seek(-5)
  expect(clock.time).toBe(0)
  clock.seek(50)
  expect(clock.time).toBe(10)
})

test('previewing shows another moment without moving playback', () => {
  const clock = new RaceClock(100)
  clock.seek(20)
  clock.setPreview(70)
  expect(clock.viewTime).toBe(70)
  expect(clock.time).toBe(20)
  clock.setPreview(null)
  expect(clock.viewTime).toBe(20)
})

test('tells subscribers about four times a second, not every frame', () => {
  const clock = new RaceClock(1000)
  clock.play()
  const listener = vi.fn()
  clock.subscribe(listener)
  for (let now = 1000; now < 2000; now += 16) clock.tick(now)
  expect(listener.mock.calls.length).toBeGreaterThanOrEqual(3)
  expect(listener.mock.calls.length).toBeLessThanOrEqual(5)
})
