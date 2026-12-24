import { useEffect, useRef, useState, type MouseEvent } from 'react'
import type { RaceData } from '../data/loadRace.ts'
import type { RaceClock } from '../engine/clock.ts'
import { startFrameLoop } from '../engine/frameLoop.ts'
import { restartAfter } from '../engine/lookup.ts'
import { useAtViewTime, usePlaying } from '../engine/useClock.ts'
import { useReducedMotion } from '../engine/useReducedMotion.ts'
import styles from './TrackPanel.module.css'
import { TrackRenderer } from './TrackRenderer.ts'

// The replay picks up again a few seconds before the cars do.
const BEFORE_RESTART = 5

interface Props {
  data: RaceData
  clock: RaceClock
  selected: number
  rival: number
  following: boolean
  onFollow: (car: number) => void
  onShowAll: () => void
}

export function TrackPanel({ data, clock, selected, rival, following, onFollow, onShowAll }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rendererRef = useRef<TrackRenderer>(null)
  const reducedMotion = useReducedMotion()
  const playing = usePlaying(clock)
  const restart = useAtViewTime(clock, (time) => restartAfter(data.race, time + BEFORE_RESTART))
  const [started, setStarted] = useState(false)
  if (playing && !started) setStarted(true)

  // The frame loop reads this instead of props, so a selection change doesn't restart it.
  const choiceRef = useRef({ selected, rival, following, animate: !reducedMotion, changed: true })
  useEffect(() => {
    choiceRef.current = { selected, rival, following, animate: !reducedMotion, changed: true }
  }, [selected, rival, following, reducedMotion])

  useEffect(() => {
    const canvas = canvasRef.current!
    const renderer = new TrackRenderer(canvas, data)
    rendererRef.current = renderer
    const redraw = () => {
      choiceRef.current.changed = true
    }
    const observer = new ResizeObserver(() => {
      renderer.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio)
      redraw()
    })
    observer.observe(canvas)
    // Canvas text falls back to another font until this one has arrived.
    void document.fonts.load("600 13px 'IBM Plex Sans Condensed'").then(redraw)

    let drawnTime = NaN
    let lastFrame = 0
    let zooming = false
    const stop = startFrameLoop((now) => {
      clock.tick(now)
      const choice = choiceRef.current
      // A paused picture doesn't change, so it isn't drawn again.
      if (choice.changed || zooming || clock.viewTime !== drawnTime) {
        choice.changed = false
        drawnTime = clock.viewTime
        zooming = renderer.draw({ ...choice, time: drawnTime }, Math.min(now - lastFrame, 50))
      }
      lastFrame = now
    })
    return () => {
      stop()
      observer.disconnect()
    }
  }, [data, clock])

  const carUnder = (event: MouseEvent) => {
    const { offsetX, offsetY } = event.nativeEvent
    return rendererRef.current?.carAt(offsetX, offsetY) ?? null
  }
  const code = data.race.drivers[selected]!.code

  return (
    <section className={styles.panel} aria-label="Track">
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        role="img"
        aria-label={`Map of ${data.race.circuit} with every car's position. The leaderboard lists the same cars.`}
        onClick={(event) => {
          const car = carUnder(event)
          if (car !== null) onFollow(car)
        }}
        onMouseMove={(event) => {
          event.currentTarget.style.cursor = carUnder(event) === null ? 'default' : 'pointer'
        }}
      />
      <button
        type="button"
        className={styles.view}
        onClick={() => (following ? onShowAll() : onFollow(selected))}
      >
        {following ? 'Show whole track' : `Follow ${code}`}
      </button>
      {started && restart !== null && (
        <button type="button" className={styles.skip} onClick={() => clock.seek(restart - BEFORE_RESTART)}>
          Skip to the restart
        </button>
      )}
      {!started && (
        <button type="button" className={styles.play} onClick={() => clock.play()}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 4l13 8-13 8z" />
          </svg>
          Play race
        </button>
      )}
    </section>
  )
}
