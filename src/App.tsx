import { useCallback, useEffect, useState } from 'react'
import styles from './App.module.css'
import { loadRace, loadRaceList, type RaceData } from './data/loadRace.ts'
import type { RaceEntry } from './data/types.ts'
import { readRace } from './engine/shareLink.ts'
import { Replay } from './Replay.tsx'

type State =
  | { status: 'loading'; entry?: RaceEntry }
  | { status: 'failed'; reason: string }
  | { status: 'ready'; data: RaceData; entry: RaceEntry; races: RaceEntry[] }

export function App() {
  const [state, setState] = useState<State>({ status: 'loading' })
  // The race comes from the address, so links, reloads and the back button all agree.
  const [search, setSearch] = useState(window.location.search)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    const show = (next: State) => {
      // Another race may have been picked while this one was still loading.
      if (current) setState(next)
    }
    const load = async () => {
      const races = await loadRaceList()
      const id = readRace(search, races.map((race) => race.id))
      const entry = races.find((race) => race.id === id)!
      show({ status: 'loading', entry })
      show({ status: 'ready', data: await loadRace(id), entry, races })
    }
    load().catch((error: unknown) =>
      show({ status: 'failed', reason: error instanceof Error ? error.message : String(error) }),
    )
    return () => {
      current = false
    }
  }, [search, attempt])

  useEffect(() => {
    const onBack = () => setSearch(window.location.search)
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [])

  const pick = useCallback((id: string) => {
    window.history.pushState(null, '', `?race=${id}`)
    setState({ status: 'loading' })
    setSearch(window.location.search)
  }, [])

  if (state.status === 'ready') {
    return <Replay key={state.entry.id} data={state.data} raceId={state.entry.id} races={state.races} onPick={pick} />
  }
  if (state.status === 'loading') {
    const { entry } = state
    return (
      <main className={styles.message}>
        <div role="status">
          <h1>{entry ? `Loading ${entry.name} ${entry.year}` : 'Loading the race'}</h1>
          <p>Fetching every car's position{entry && `, about ${(entry.bytes / 1024 / 1024).toFixed(1)} MB`}.</p>
        </div>
      </main>
    )
  }
  return (
    <main className={styles.message}>
      <div role="alert">
        <h1>The race didn't load</h1>
        <p>Check your connection, then try again.</p>
        <p className={styles.reason}>{state.reason}</p>
      </div>
      <button
        type="button"
        onClick={() => {
          setState({ status: 'loading' })
          setAttempt((count) => count + 1)
        }}
      >
        Try again
      </button>
    </main>
  )
}
