import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { encodePositions, MISSING } from '../src/data/binary.ts'
import type { RaceEntry } from '../src/data/types.ts'
import { fetchRace, type RawSession } from './fetch-race.ts'
import { fetchRows } from './openf1.ts'
import { shapeRace } from './shape-race.ts'

/*
 * npm run build-race -- "2024 Silverstone" "2023 Las Vegas"
 *
 * A race is a year plus its circuit, city or country, or an OpenF1 session key.
 * "2024" alone is every race of that season that isn't built yet, and "latest"
 * is the same for this season. The GitHub workflow uses those two.
 * Each one gets a folder in public/races and a line in index.json, which the
 * race menu reads. A race that can't be built is skipped, and the rest carry on.
 */
const OUTPUT_DIR = join('public', 'races')
const INDEX_FILE = join(OUTPUT_DIR, 'index.json')
// OpenF1 can still be correcting a race on the day itself.
const SETTLE_MS = 24 * 60 * 60_000
const BUILD = 2
// Version 1 began these two at the restart, because lap 1 was stopped: Japan and Monaco 2024.
// A season run makes them again, once.
const NEEDS_BUILD = new Map([[9496, 2], [9523, 2]])
const isCurrent = ({ session, build = 1 }: RaceEntry) => build >= (NEEDS_BUILD.get(session) ?? 1)
const kb = (bytes: number) => `${Math.round(bytes / 1024)} KB`

async function racesIn(year: string | number): Promise<RawSession[]> {
  // Not cached: during a season the list grows.
  const races = await fetchRows<RawSession>(null, 'sessions', `year=${year}&session_name=Race`)
  return races
    .filter((race) => !race.is_cancelled && Date.parse(race.date_end) < Date.now() - SETTLE_MS)
    .sort((a, b) => Date.parse(a.date_start) - Date.parse(b.date_start))
}

/** Turns one argument into session keys. A whole season leaves out the races that are already built. */
async function findSessions(wanted: string, built: Set<number>): Promise<number[]> {
  if (wanted === 'latest') {
    const season = await racesIn(new Date().getUTCFullYear())
    return season.map((race) => race.session_key).filter((key) => !built.has(key))
  }
  if (/^20\d\d$/.test(wanted)) {
    return (await racesIn(wanted)).map((race) => race.session_key).filter((key) => !built.has(key))
  }
  if (/^\d+$/.test(wanted)) return [Number(wanted)]
  const [, year, place] = /^(\d{4})\s+(.+)$/.exec(wanted) ?? []
  if (!year || !place) throw new Error('Write it as a year and a place, like "2024 Silverstone"')
  const races = await racesIn(year)
  const found = races.filter((race) =>
    [race.circuit_short_name, race.location, race.country_name].some((name) => name.toLowerCase() === place.toLowerCase()),
  )
  if (found.length === 1) return [found[0]!.session_key]
  const names = races.map((race) => race.circuit_short_name).join(', ')
  throw new Error(`${found.length === 0 ? 'No race' : 'More than one race'} matches. Circuits in ${year}: ${names}`)
}

async function build(session: number): Promise<RaceEntry> {
  const { race, positions } = shapeRace(await fetchRace(session))
  const missing = positions.x.reduce((count, value) => count + Number(value === MISSING), 0) / positions.x.length
  // Retired cars leave gaps, so some is normal. Half of everything is not.
  if (missing > 0.5) throw new Error(`${Math.round(missing * 100)}% of the car positions are missing`)

  const json = JSON.stringify(race)
  // Not every static host compresses .bin files, so the file is compressed here.
  const compressed = gzipSync(new Uint8Array(encodePositions(positions)), { level: 9 })
  const bytes = gzipSync(json, { level: 9 }).length + compressed.length
  const id = `${race.year}-${race.name.replace(/ grand prix/i, '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`

  await mkdir(join(OUTPUT_DIR, id), { recursive: true })
  await writeFile(join(OUTPUT_DIR, id, 'race.json'), json)
  await writeFile(join(OUTPUT_DIR, id, 'positions.bin'), compressed)
  console.log(`\n${race.year} ${race.name}: ${race.totalLaps} laps, ${race.drivers.length} drivers, ${kb(bytes)}, ${(missing * 100).toFixed(1)}% of positions missing\n`)
  return { id, session, name: race.name, year: race.year, circuit: race.circuit, bytes, build: BUILD }
}

const wanted = process.argv.slice(2)
if (wanted.length === 0) {
  console.error('Usage: npm run build-race -- "2024 Silverstone" "2023 Las Vegas"')
  process.exit(1)
}

const readIndex = async () => JSON.parse(await readFile(INDEX_FILE, 'utf8').catch(() => '[]')) as RaceEntry[]
const skipped: string[] = []
const skip = (name: string, error: unknown) => {
  skipped.push(`${name}: ${error instanceof Error ? error.message : String(error)}`)
  console.error(`Skipped. ${skipped.at(-1)}`)
}

for (const name of wanted) {
  console.log(`\n=== ${name} ===`)
  const built = new Set((await readIndex()).filter(isCurrent).map((entry) => entry.session))
  const sessions = await findSessions(name, built).catch((error: unknown) => {
    skip(name, error)
    return []
  })
  for (const [index, session] of sessions.entries()) {
    console.log(`\nRace ${index + 1} of ${sessions.length}, session ${session}`)
    try {
      const entry = await build(session)
      const others = (await readIndex()).filter(({ id }) => id !== entry.id)
      const sorted = [...others, entry].sort((a, b) => b.year - a.year || b.session - a.session)
      // Saved after every race, so stopping halfway keeps the finished ones.
      await writeFile(INDEX_FILE, `${JSON.stringify(sorted, null, 2)}\n`)
    } catch (error) {
      skip(`${name}, session ${session}`, error)
    }
  }
}
// The first version kept its only race here. Nothing reads it any more.
await rm(join('public', 'race'), { recursive: true, force: true })
console.log(skipped.length === 0 ? 'All races are ready.' : `Skipped:\n  ${skipped.join('\n  ')}`)
