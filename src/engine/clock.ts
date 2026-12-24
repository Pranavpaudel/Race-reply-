export const SPEEDS = [1, 5, 20, 60] as const
export type Speed = (typeof SPEEDS)[number]

const PUBLISH_EVERY_MS = 250
// A longer pause between frames means the browser stalled or the tab was hidden.
// Without a limit, one late frame at 60x would skip a minute of racing.
const LONGEST_FRAME_MS = 250

/**
 * The single source of race time. It lives outside React because it changes
 * every frame: the canvas reads `viewTime` directly, while React components
 * subscribe and hear about it four times a second.
 */
export class RaceClock {
  readonly duration: number
  time = 0
  speed: Speed = 1
  playing = false
  /** A moment being looked at without moving playback, set by hovering the compare chart. */
  preview: number | null = null
  /** viewTime as subscribers last heard it. React needs a value that holds still between announcements. */
  publishedTime = 0

  private lastFrame: number | null = null
  private lastPublish = 0
  private listeners = new Set<() => void>()

  constructor(duration: number) {
    this.duration = duration
  }

  /** The moment on screen. */
  get viewTime(): number {
    return this.preview ?? this.time
  }

  /** Moves time forward. Called once a frame with the frame's timestamp. */
  tick(now: number): void {
    const elapsed = this.lastFrame === null ? 0 : Math.min(now - this.lastFrame, LONGEST_FRAME_MS)
    this.lastFrame = now
    if (!this.playing) return

    this.time = Math.min(this.duration, this.time + (elapsed / 1000) * this.speed)
    if (this.time === this.duration) this.pause()
    else if (now - this.lastPublish >= PUBLISH_EVERY_MS) {
      this.lastPublish = now
      this.publish()
    }
  }

  play(): void {
    if (this.time >= this.duration) this.time = 0
    this.playing = true
    this.publish()
  }

  pause(): void {
    this.playing = false
    this.publish()
  }

  toggle(): void {
    if (this.playing) this.pause()
    else this.play()
  }

  seek(time: number): void {
    this.time = Math.min(this.duration, Math.max(0, time))
    this.publish()
  }

  setSpeed(speed: Speed): void {
    this.speed = speed
    this.publish()
  }

  setPreview(time: number | null): void {
    this.preview = time
    this.publish()
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private publish(): void {
    this.publishedTime = this.viewTime
    for (const listener of this.listeners) listener()
  }
}
