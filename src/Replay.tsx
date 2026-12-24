import { useEffect, useState, type MouseEvent } from 'react'
import type { RaceData } from './data/loadRace.ts'
import type { RaceEntry } from './data/types.ts'
import { RaceClock } from './engine/clock.ts'
import { hasRetired, orderAt } from './engine/lookup.ts'
import { readMoment, writeMoment } from './engine/shareLink.ts'
import { Compare } from './panels/Compare.tsx'
import { Header } from './panels/Header.tsx'
import { Leaderboard } from './panels/Leaderboard.tsx'
import { Strategy } from './panels/Strategy.tsx'
import { Timeline } from './panels/Timeline.tsx'
import styles from './Replay.module.css'
import { TrackPanel } from './track/TrackPanel.tsx'

const TABS = ['Leaderboard', 'Strategy', 'Compare'] as const
const JUMP_SECONDS = 10
const ADDRESS_UPDATE_MS = 1000

interface Props {
  data: RaceData
  raceId: string
  races: RaceEntry[]
  onPick: (id: string) => void
}

export function Replay({ data, raceId, races, onPick }: Props) {
  const { race } = data
  const [initial] = useState(() => {
    // The two cars that finished first make the most interesting default comparison.
    const [selected, rival] = race.order.rows.at(-1)!
    return readMoment(window.location.search, race.drivers, {
      // A moment before the start: everyone is on the grid.
      time: race.lightsOut - 5,
      speed: 1,
      selected: selected!,
      rival: rival!,
    })
  })
  const [clock] = useState(() => {
    const created = new RaceClock(race.duration)
    created.setSpeed(initial.speed)
    created.seek(initial.time)
    return created
  })
  const [pair, setPair] = useState({ selected: initial.selected, rival: initial.rival })
  const [following, setFollowing] = useState(false)
  const [tab, setTab] = useState<(typeof TABS)[number]>('Leaderboard')

  const select = (car: number) =>
    // Picking the rival swaps the two, so a driver is never compared with themselves.
    setPair(({ selected, rival }) => ({ selected: car, rival: car === rival ? selected : rival }))
  const setRival = (car: number) =>
    setPair(({ selected, rival }) => ({ selected: car === selected ? rival : selected, rival: car }))

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      const target = event.target as HTMLElement
      // A focused menu needs the arrows, and a focused button needs Space.
      if (target.closest('select')) return
      if (event.key === ' ' && target.closest('button')) return

      if (event.key === ' ') {
        if (!event.repeat) clock.toggle()
      } else if (event.key === 'ArrowLeft') clock.seek(clock.time - JUMP_SECONDS)
      else if (event.key === 'ArrowRight') clock.seek(clock.time + JUMP_SECONDS)
      else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        const order = orderAt(race, clock.viewTime).filter((car) => !hasRetired(race.drivers[car]!, clock.viewTime))
        const place = order.indexOf(pair.selected)
        const step = event.key === 'ArrowUp' ? -1 : 1
        const next = place < 0 ? order.at(-1) : order[place + step]
        if (next !== undefined) select(next)
      } else return
      // Stops the page scrolling and the timeline slider moving a second time.
      event.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [clock, race, pair.selected])

  useEffect(() => {
    // Browsers limit how often the address can change, so it is updated once a second.
    const update = () => {
      const search = writeMoment(raceId, { time: clock.time, speed: clock.speed, ...pair }, race.drivers)
      if (search !== window.location.search) window.history.replaceState(null, '', search + window.location.hash)
    }
    const timer = setInterval(update, ADDRESS_UPDATE_MS)
    return () => clearInterval(timer)
  }, [clock, race, raceId, pair])

  // A mouse click shouldn't leave focus on a button, or the next Space would press it again.
  const keepFocus = (event: MouseEvent) => {
    if ((event.target as HTMLElement).closest('button')) event.preventDefault()
  }

  return (
    <div className={styles.screen} onMouseDown={keepFocus}>
      <Header race={race} clock={clock} raceId={raceId} races={races} onPick={onPick} />
      <main className={styles.main} data-tab={tab}>
        <TrackPanel
          data={data}
          clock={clock}
          selected={pair.selected}
          rival={pair.rival}
          following={following}
          onFollow={(car) => {
            select(car)
            setFollowing(true)
          }}
          onShowAll={() => setFollowing(false)}
        />
        <Timeline race={race} clock={clock} selected={pair.selected} />
        <div className={styles.tabs} role="group" aria-label="Panels">
          {TABS.map((name) => (
            <button key={name} type="button" aria-pressed={tab === name} onClick={() => setTab(name)}>
              {name}
            </button>
          ))}
        </div>
        <Leaderboard race={race} clock={clock} selected={pair.selected} onSelect={select} />
        <Strategy race={race} clock={clock} selected={pair.selected} />
        <Compare race={race} clock={clock} {...pair} onSelect={select} onRival={setRival} />
      </main>
      <footer className={styles.footer}>
        Unofficial fan project, not associated with Formula 1. Data from OpenF1.
      </footer>
    </div>
  )
}
