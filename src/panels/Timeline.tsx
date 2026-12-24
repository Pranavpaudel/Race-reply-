import { memo, type CSSProperties } from 'react'
import type { Race } from '../data/types.ts'
import { SPEEDS, type RaceClock } from '../engine/clock.ts'
import { formatTime, PERIOD_NAME, PERIOD_SHORT } from '../engine/format.ts'
import { raceLapAt } from '../engine/lookup.ts'
import { usePlaying, useSpeed, useViewTime } from '../engine/useClock.ts'
import styles from './Timeline.module.css'

interface Props {
  race: Race
  clock: RaceClock
  selected: number
}

export function Timeline({ race, clock, selected }: Props) {
  const time = useViewTime(clock)
  const playing = usePlaying(clock)
  const speed = useSpeed(clock)

  return (
    <section className={styles.panel} aria-label="Timeline">
      <div className={styles.controls}>
        <button type="button" className={styles.play} onClick={() => clock.toggle()}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l13 8-13 8z'} />
          </svg>
          {playing ? 'Pause' : 'Play'}
        </button>
        <div className={styles.speeds} role="group" aria-label="Playback speed">
          {SPEEDS.map((option) => (
            <button key={option} type="button" aria-pressed={speed === option} onClick={() => clock.setSpeed(option)}>
              {option}x
            </button>
          ))}
        </div>
      </div>
      <div className={styles.tracks}>
        <Marks race={race} selected={selected} />
        {/* The variable sits here and not on the parent, where every mark would inherit it and be restyled. */}
        <div
          className={styles.playhead}
          style={{ '--now': time / race.duration } as CSSProperties}
          aria-hidden="true"
        />
        {/* A native slider brings touch dragging and screen reader support with it. */}
        <input
          type="range"
          className={styles.slider}
          min={0}
          max={race.duration}
          step={1}
          value={time}
          aria-label="Race time"
          aria-valuetext={`Lap ${raceLapAt(race, time)}, ${formatTime(time - race.lightsOut)}`}
          onChange={(event) => clock.seek(event.target.valueAsNumber)}
        />
      </div>
    </section>
  )
}

/** What happened when: laps, safety cars and flags, and pit stops. None of it moves during playback. */
const Marks = memo(function Marks({ race, selected }: { race: Race; selected: number }) {
  const at = (time: number) => `${(time / race.duration) * 100}%`
  const driver = race.drivers[selected]!
  // Lap marks follow the leader, so each lap is placed when the first car started it.
  const lapMarks = Array.from({ length: Math.floor(race.totalLaps / 10) }, (_, index) => (index + 1) * 10).map(
    (lap) => ({ lap, time: Math.min(...race.drivers.map((entry) => entry.lapStarts[lap - 1] ?? Infinity)) }),
  )
  const flags = race.periods.filter((period) => period.kind === 'yellow-flag')
  const stoppages = race.periods.filter((period) => period.kind !== 'yellow-flag')

  return (
    <>
      <div className={styles.lane}>
        <span className={styles.laneName}>Laps</span>
        {lapMarks.map(({ lap, time }) => (
          <span key={lap} className={styles.lap} style={{ left: at(time) }}>
            {lap}
          </span>
        ))}
      </div>
      <div className={styles.lane}>
        <span className={styles.laneName}>Flags</span>
        {flags.map((period, index) => (
          <span
            key={index}
            className={styles.yellow}
            title={PERIOD_NAME[period.kind]}
            style={{ left: at(period.from), width: at(period.to - period.from) }}
          />
        ))}
        {stoppages.map((period) => (
          <span
            key={period.from}
            className={styles.stoppage}
            title={PERIOD_NAME[period.kind]}
            style={{ left: at(period.from), width: at(period.to - period.from) }}
          >
            <span className={styles.full}>{PERIOD_NAME[period.kind]}</span>
            <span className={styles.short}>{PERIOD_SHORT[period.kind]}</span>
          </span>
        ))}
      </div>
      <div className={styles.lane}>
        <span className={styles.laneName}>Pits</span>
        {race.drivers.flatMap((entry) =>
          entry.pitStops.map((stop) => (
            <span
              key={`${entry.code}-${stop.time}`}
              className={styles.pit}
              data-selected={entry === driver}
              title={`${entry.code} pits, lap ${stop.lap}`}
              style={{ left: at(stop.time) }}
            />
          )),
        )}
      </div>
    </>
  )
})
