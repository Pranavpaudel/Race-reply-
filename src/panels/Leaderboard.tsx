import { useLayoutEffect, useRef, type RefObject } from 'react'
import type { Driver, Race } from '../data/types.ts'
import type { RaceClock } from '../engine/clock.ts'
import { formatGap } from '../engine/format.ts'
import { gapAt, hasRetired, orderAt, stintAt } from '../engine/lookup.ts'
import { useViewTime } from '../engine/useClock.ts'
import { useReducedMotion } from '../engine/useReducedMotion.ts'
import styles from './Leaderboard.module.css'
import { Tyre } from './Tyre.tsx'

interface Props {
  race: Race
  clock: RaceClock
  selected: number
  onSelect: (car: number) => void
}

export function Leaderboard({ race, clock, selected, onSelect }: Props) {
  const time = useViewTime(clock)
  const order = orderAt(race, time)
  const bodyRef = useRef<HTMLTableSectionElement>(null)
  // While previewing, the order can jump around the whole race, and sliding would only blur it.
  useSlidingRows(bodyRef, order, clock.preview === null)

  return (
    <section className={styles.panel} aria-label="Leaderboard">
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">
              <abbr title="Position">Pos</abbr>
            </th>
            <th scope="col">Driver</th>
            <th scope="col">Gap to leader</th>
            <th scope="col">Tyre</th>
          </tr>
        </thead>
        <tbody ref={bodyRef}>
          {order.map((car, index) => {
            const driver = race.drivers[car]!
            const retired = hasRetired(driver, time)
            const stint = stintAt(driver, time)
            return (
              <tr key={car} data-selected={car === selected} data-retired={retired} onClick={() => onSelect(car)}>
                <td>{retired ? '' : index + 1}</td>
                <th scope="row">
                  <button type="button" aria-pressed={car === selected} title={`${driver.name}, ${driver.team}`}>
                    <span className={styles.team} style={{ background: driver.colour }} />
                    {driver.code}
                  </button>
                </th>
                <td>{gapText(driver, time, index, retired)}</td>
                <td>{stint && !retired && <Tyre compound={stint.compound} />}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}

function gapText(driver: Driver, time: number, index: number, retired: boolean): string {
  if (retired) return 'Retired'
  if (index === 0) return 'Leader'
  return formatGap(gapAt(driver, time))
}

/** When the order changes, starts each moved row where it was and slides it into place. */
function useSlidingRows(
  bodyRef: RefObject<HTMLTableSectionElement | null>,
  order: number[],
  allowed: boolean,
) {
  const previous = useRef(order)
  const reducedMotion = useReducedMotion()
  useLayoutEffect(() => {
    const before = previous.current
    previous.current = order
    if (before === order || reducedMotion || !allowed) return
    const rows = bodyRef.current?.rows
    // Read once, before any animation starts. Reading it per row would make the
    // browser redo layout for every row that moves.
    const rowHeight = rows?.[0]?.offsetHeight ?? 0
    order.forEach((car, index) => {
      const row = rows?.[index]
      const moved = before.indexOf(car) - index
      if (!row || moved === 0) return
      row.animate(
        [{ transform: `translateY(${moved * rowHeight}px)` }, { transform: 'none' }],
        { duration: 350, easing: 'ease-out' },
      )
    })
  }, [bodyRef, order, reducedMotion, allowed])
}
