import { memo, useMemo, type PointerEvent } from 'react'
import type { Race } from '../data/types.ts'
import type { RaceClock } from '../engine/clock.ts'
import { headToHead, leaderChanges, type GapPoint } from '../engine/headToHead.ts'
import { lastAtOrBefore } from '../engine/lookup.ts'
import { useViewTime } from '../engine/useClock.ts'
import styles from './Compare.module.css'

interface Props {
  race: Race
  clock: RaceClock
  selected: number
  rival: number
  onSelect: (car: number) => void
  onRival: (car: number) => void
}

export function Compare({ race, clock, selected, rival, onSelect, onRival }: Props) {
  const time = useViewTime(clock)
  const driver = race.drivers[selected]!
  const other = race.drivers[rival]!
  const chart = useMemo(() => {
    const points = headToHead(driver, other, race.lightsOut, leaderChanges(race))
    return { points, times: points.map((point) => point.time), ...pickScale(points) }
  }, [driver, other, race])

  const lead = chart.points[lastAtOrBefore(chart.times, time)]?.lead ?? null
  const x = (at: number) => (at / race.duration) * 100
  const y = (seconds: number) => ((chart.top - seconds) / (chart.top - chart.bottom)) * 100

  const timeUnder = (event: PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect()
    return Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * race.duration
  }

  return (
    <section className={styles.panel} aria-labelledby="compare-title">
      <div className={styles.heading}>
        <h2 id="compare-title">Compare</h2>
        <DriverMenu label="Driver" race={race} value={selected} onChange={onSelect} />
        <span>and</span>
        <DriverMenu label="Compared with" race={race} value={rival} onChange={onRival} />
        <p className={styles.reading}>{describe(lead, driver.code, other.code)}</p>
      </div>
      {chart.times.length === 0 ? (
        <p className={styles.empty}>There is no gap data for this pair.</p>
      ) : (
        <div className={styles.chart}>
          {chart.ticks.map((tick) => (
            <span key={tick} className={styles.tick} style={{ top: `${y(tick)}%` }}>
              {Math.abs(tick)}s
            </span>
          ))}
          <div
            className={styles.plot}
            role="img"
            aria-label={`Gap between ${driver.code} and ${other.code} across the race. ${describe(lead, driver.code, other.code)} at this moment.`}
            onPointerMove={(event) => clock.setPreview(timeUnder(event))}
            onPointerLeave={() => clock.setPreview(null)}
            onPointerCancel={() => clock.setPreview(null)}
            onClick={(event) => clock.seek(timeUnder(event as PointerEvent<HTMLDivElement>))}
          >
            <GapLine race={race} chart={chart} />
            {chart.top > 0 && <span className={styles.ahead}>{driver.code} ahead</span>}
            {chart.bottom < 0 && <span className={styles.behind}>{other.code} ahead</span>}
            <span className={styles.now} style={{ left: `${x(time)}%` }} />
            {lead !== null && <span className={styles.dot} style={{ left: `${x(time)}%`, top: `${y(lead)}%` }} />}
          </div>
        </div>
      )}
    </section>
  )
}

interface Scale {
  top: number
  bottom: number
  ticks: number[]
}

/** The part of the chart that stays the same while the race plays. */
const GapLine = memo(function GapLine({ race, chart }: { race: Race; chart: Scale & { points: GapPoint[] } }) {
  const { points, top, bottom, ticks } = chart
  const percent = (time: number) => `${(time / race.duration) * 100}%`
  const y = (seconds: number) => ((top - seconds) / (top - bottom)) * 100
  return (
    <div className={styles.still}>
      {race.periods
        .filter((period) => period.kind !== 'yellow-flag')
        .map((period) => (
          <span
            key={period.from}
            className={styles.period}
            style={{ left: percent(period.from), width: percent(period.to - period.from) }}
          />
        ))}
      {/* The box stretches to fit, and non-scaling-stroke keeps the line an even 2px. */}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {ticks.map((tick) => (
          <line key={tick} className={tick === 0 ? styles.zero : styles.grid} x1={0} x2={100} y1={y(tick)} y2={y(tick)} />
        ))}
        <path className={styles.line} d={drawLine(points, race.duration, top, bottom)} />
      </svg>
    </div>
  )
})

interface MenuProps {
  label: string
  race: Race
  value: number
  onChange: (car: number) => void
}

function DriverMenu({ label, race, value, onChange }: MenuProps) {
  return (
    <select
      className={styles.menu}
      aria-label={label}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
    >
      {race.drivers.map((driver, car) => (
        <option key={driver.code} value={car}>
          {driver.code}
        </option>
      ))}
    </select>
  )
}

function describe(lead: number | null, code: string, rivalCode: string): string {
  if (lead === null) return 'No gap in seconds'
  return `${lead >= 0 ? code : rivalCode} ahead by ${Math.abs(lead).toFixed(1)}s`
}

/** Picks round tick values that cover the data and always include zero. */
function pickScale(points: GapPoint[]): Scale {
  const leads = points.flatMap((point) => point.lead ?? [])
  const highest = Math.max(0, ...leads)
  const lowest = Math.min(0, ...leads)
  const step = [1, 2, 5, 10, 20, 50, 100].find((size) => (highest - lowest) / size <= 5) ?? 200
  const top = Math.max(step, Math.ceil(highest / step) * step)
  const bottom = Math.floor(lowest / step) * step
  const ticks = []
  for (let tick = bottom; tick <= top; tick += step) ticks.push(tick)
  return { top, bottom, ticks }
}

// A pit stop can leave a minute without readings. The line is joined across that, and a longer hole stays open.
const LONGEST_JOIN_SECONDS = 60

function drawLine(points: GapPoint[], duration: number, top: number, bottom: number): string {
  let path = ''
  let drawnUntil = -Infinity
  for (const { time, lead } of points) {
    if (lead !== null) {
      const x = (time / duration) * 100
      const y = ((top - lead) / (top - bottom)) * 100
      path += `${time - drawnUntil <= LONGEST_JOIN_SECONDS ? 'L' : 'M'}${x.toFixed(3)} ${y.toFixed(2)}`
      drawnUntil = time
    }
  }
  return path
}
