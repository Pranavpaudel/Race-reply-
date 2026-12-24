import type { CSSProperties } from 'react'
import type { Race } from '../data/types.ts'
import type { RaceClock } from '../engine/clock.ts'
import { COMPOUND_COLOUR, COMPOUND_LETTER, COMPOUND_NAME } from '../engine/format.ts'
import { orderAt, raceLapAt } from '../engine/lookup.ts'
import { useAtViewTime } from '../engine/useClock.ts'
import styles from './Strategy.module.css'

interface Props {
  race: Race
  clock: RaceClock
  selected: number
}

export function Strategy({ race, clock, selected }: Props) {
  // Laps and positions change far less often than the time does.
  const lap = useAtViewTime(clock, (time) => raceLapAt(race, time))
  const order = useAtViewTime(clock, (time) => orderAt(race, time))
  const percent = (laps: number) => `${(laps / race.totalLaps) * 100}%`

  return (
    <section className={styles.panel} aria-labelledby="strategy-title">
      <h2 id="strategy-title">Tyre strategy</h2>
      <div className={styles.chart}>
        <ol className={styles.rows}>
          {order.map((car) => {
            const driver = race.drivers[car]!
            const summary = driver.stints
              .map((stint) => `${COMPOUND_NAME[stint.compound]} laps ${stint.fromLap} to ${stint.toLap}`)
              .join(', ')
            return (
              <li key={car} className={styles.row} data-selected={car === selected}>
                <span className={styles.code}>{driver.code}</span>
                <span className={styles.bar} role="img" aria-label={summary}>
                  {driver.stints.map((stint) => (
                    <span
                      key={stint.fromLap}
                      className={styles.stint}
                      data-started={lap >= stint.fromLap}
                      title={`${driver.code}: ${COMPOUND_NAME[stint.compound]}, laps ${stint.fromLap} to ${stint.toLap}`}
                      style={{
                        left: percent(stint.fromLap - 1),
                        width: percent(stint.toLap - stint.fromLap + 1),
                        '--tyre': COMPOUND_COLOUR[stint.compound],
                        '--done': (lap - stint.fromLap + 1) / (stint.toLap - stint.fromLap + 1),
                      } as CSSProperties}
                    >
                      <span className={styles.done} />
                      <span className={styles.letter}>{COMPOUND_LETTER[stint.compound]}</span>
                    </span>
                  ))}
                </span>
              </li>
            )
          })}
        </ol>
        <div className={styles.plot} aria-hidden="true">
          <div className={styles.now} style={{ left: percent(lap - 0.5) }} />
          <span className={styles.lap} style={{ '--at': percent(lap - 0.5) } as CSSProperties}>
            Lap {lap}
          </span>
        </div>
      </div>
    </section>
  )
}
