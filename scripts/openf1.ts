import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const API = 'https://api.openf1.org/v1'
// The free tier allows 30 requests a minute, so requests start at least this far apart.
const PAUSE_MS = 2100
const MAX_ATTEMPTS = 7

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
let lastRequestAt = 0

async function requestWithRetry(url: string): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    await wait(Math.max(0, lastRequestAt + PAUSE_MS - Date.now()))
    lastRequestAt = Date.now()

    let problem: string
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(60_000) })
      if (response.ok) return await response.text()
      problem = `HTTP ${response.status}`
      // OpenF1 answers 404 when a query matches no rows. That is a gap, not a failure.
      if (response.status === 404) return '[]'
      if (response.status !== 429 && response.status < 500) {
        throw new Error(`${problem} for ${url}`, { cause: 'permanent' })
      }
    } catch (error) {
      if (error instanceof Error && error.cause === 'permanent') throw error
      problem = String(error)
    }

    if (attempt === MAX_ATTEMPTS) throw new Error(`${problem} after ${attempt} attempts: ${url}`)
    const backoff = 2000 * 2 ** (attempt - 1)
    console.warn(`  ${problem}, trying again in ${backoff / 1000}s`)
    await wait(backoff)
  }
}

/** Fetches one OpenF1 query, or reads it from the cache if an earlier run already did. No folder means no cache. */
export async function fetchRows<Row>(
  cacheDir: string | null,
  endpoint: string,
  query: string,
): Promise<Row[]> {
  const url = `${API}/${endpoint}?${query}`
  if (cacheDir === null) return JSON.parse(await requestWithRetry(url)) as Row[]

  const hash = createHash('sha1').update(query).digest('hex').slice(0, 10)
  const file = join(cacheDir, `${endpoint}-${hash}.json`)
  if (existsSync(file)) return JSON.parse(await readFile(file, 'utf8')) as Row[]

  const body = await requestWithRetry(url)
  const rows = JSON.parse(body) as Row[]
  await mkdir(cacheDir, { recursive: true })
  // Write then rename, so stopping the script midway can't leave half a file in the cache.
  await writeFile(`${file}.part`, body)
  await rename(`${file}.part`, file)
  return rows
}
