import type { Race, RaceEntry } from '../data/types.ts'
import type { RaceClock } from '../engine/clock.ts'
import { formatTime, PERIOD_NAME } from '../engine/format.ts'
import { periodAt, raceLapAt } from '../engine/lookup.ts'
import { useViewTime } from '../engine/useClock.ts'
import styles from './Header.module.css'

interface Props {
  race: Race
  clock: RaceClock
  raceId: string
  races: RaceEntry[]
  onPick: (id: string) => void
}

export function Header({ race, clock, raceId, races, onPick }: Props) {
  const time = useViewTime(clock)
  const years = [...new Set(races.map((entry) => entry.year))]
  const period = periodAt(race, time)
  const finished = race.drivers.some((driver) => driver.finishedAt !== null && time >= driver.finishedAt)
  const status = finished
    ? 'Finished'
    : time < race.lightsOut
      ? 'On the grid'
      : period
        ? PERIOD_NAME[period]
        : 'Track clear'

  return (
    <header className={styles.header}>
      {races.length > 1 ? (
        <div className={styles.name}>
          <h1 className={styles.hidden}>
            {race.name} {race.year}
          </h1>
          <select aria-label="Race" value={raceId} onChange={(event) => onPick(event.target.value)}>
            {years.map((year) => (
              <optgroup key={year} label={String(year)}>
                {races
                  .filter((entry) => entry.year === year)
                  .map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name} {year}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </div>
      ) : (
        <h1 className={styles.name}>
          {race.name} {race.year}
        </h1>
      )}
      <p className={styles.status} data-alert={period !== null && !finished}>
        {status}
      </p>
      <p className={styles.lap}>
        Lap <strong>{raceLapAt(race, time)}</strong> of {race.totalLaps}
      </p>
      <p className={styles.time}>{formatTime(time - race.lightsOut)}</p>
    </header>
  )
}
