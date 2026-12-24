import type { WorkerReply } from './positions.worker.ts'
import type { Positions, Race, RaceEntry } from './types.ts'

export interface RaceData {
  race: Race
  positions: Positions
}

// The worker's own address differs from the page's, so it needs a full URL.
const fileUrl = (path: string) => new URL(`races/${path}`, document.baseURI).href

export async function loadRaceList(): Promise<RaceEntry[]> {
  const response = await fetch(fileUrl('index.json'))
  if (!response.ok) throw new Error(`The list of races returned HTTP ${response.status}`)
  return (await response.json()) as RaceEntry[]
}

export async function loadRace(id: string): Promise<RaceData> {
  const [race, positions] = await Promise.all([loadDetails(id), loadPositions(id)])
  if (race.drivers.length !== positions.carCount) throw new Error('The race files do not match each other')
  return { race, positions }
}

async function loadDetails(id: string): Promise<Race> {
  const response = await fetch(fileUrl(`${id}/race.json`))
  if (!response.ok) throw new Error(`Race details returned HTTP ${response.status}`)
  return (await response.json()) as Race
}

function loadPositions(id: string): Promise<Positions> {
  const worker = new Worker(new URL('./positions.worker.ts', import.meta.url), { type: 'module' })
  return new Promise<Positions>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
      if ('error' in data) reject(new Error(data.error))
      else resolve(data.positions)
    }
    worker.onerror = () => reject(new Error('The position decoder could not start'))
    worker.postMessage(fileUrl(`${id}/positions.bin`))
  }).finally(() => worker.terminate())
}
