import { decodePositions } from './binary.ts'
import type { Positions } from './types.ts'

export type WorkerReply = { positions: Positions } | { error: string }

// Typed for a page, not a worker, so postMessage needs this narrower view of `self`.
const worker = self as unknown as {
  onmessage: (event: MessageEvent<string>) => void
  postMessage: (reply: WorkerReply, transfer?: Transferable[]) => void
}

worker.onmessage = async ({ data: url }) => {
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`Positions returned HTTP ${response.status}`)
    const positions = decodePositions(await decompress(await response.arrayBuffer()))
    // Transferring hands over the memory instead of copying megabytes.
    worker.postMessage({ positions }, [positions.x.buffer, positions.y.buffer])
  } catch (error) {
    worker.postMessage({ error: error instanceof Error ? error.message : String(error) })
  }
}

async function decompress(buffer: ArrayBuffer): Promise<ArrayBuffer> {
  // Some hosts label the file as gzip, and then the browser has already unpacked it.
  const [first, second] = new Uint8Array(buffer)
  if (first !== 0x1f || second !== 0x8b) return buffer
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}
