import type { RaceData } from '../data/loadRace.ts'
import { positionAt, type Point } from '../engine/interpolate.ts'
import { hasRetired, orderAt } from '../engine/lookup.ts'
import { LABEL_HEIGHT, LABEL_WIDTH, LabelLayout } from './labels.ts'
import { makeView, measureTrack, toScreen, type TrackShape, type View } from './view.ts'

const COLOUR = { background: '#0E1116', edge: '#6B7686', road: '#262D38', text: '#E6EAF0', muted: '#98A3B3' }
const FONT = "600 13px 'IBM Plex Sans Condensed', 'Arial Narrow', sans-serif"
const TRAIL_SECONDS = 7
const TRAIL_STEPS = 28
// A retired car stays visible for a while so you can see where it stopped.
const SHOW_RETIRED_SECONDS = 60
const CLICK_DISTANCE = 24
const ZOOM_MS = 350
// Narrower than this, twenty name tags bury the track.
const SMALL_MAP_WIDTH = 520

export interface Scene {
  time: number
  selected: number
  rival: number
  following: boolean
  /** Reduced motion jumps between views instead of zooming. */
  animate: boolean
}

/** Draws the track and cars. Knows nothing about React or how time moves. */
export class TrackRenderer {
  private context: CanvasRenderingContext2D
  private data: RaceData
  private shape: TrackShape
  private path: Path2D
  private labels = new LabelLayout()
  private width = 0
  private height = 0
  private pixelRatio = 1
  private follow = 0
  private lastTarget: Point
  /** Where each car was drawn, for clicks. NaN when it isn't on screen. */
  private screen: Point[]
  private scratch: Point = { x: 0, y: 0 }

  constructor(canvas: HTMLCanvasElement, data: RaceData) {
    this.context = canvas.getContext('2d', { alpha: false })!
    this.data = data
    this.shape = measureTrack(data.race.track)
    this.lastTarget = { ...this.shape.centre }
    this.path = smoothLoop(data.race.track)
    this.screen = data.race.drivers.map(() => ({ x: NaN, y: NaN }))
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.width = width
    this.height = height
    // Above 2x the extra pixels cost a lot and can't be seen.
    this.pixelRatio = Math.min(pixelRatio, 2)
    this.context.canvas.width = Math.round(width * this.pixelRatio)
    this.context.canvas.height = Math.round(height * this.pixelRatio)
  }

  /** Draws one frame. Returns true while a zoom is still running and needs more frames. */
  draw(scene: Scene, elapsedMs: number): boolean {
    const { context, width, height, pixelRatio } = this
    if (width === 0 || height === 0) return false
    const { race, positions } = this.data

    const goal = scene.following ? 1 : 0
    const step = scene.animate ? elapsedMs / ZOOM_MS : 1
    this.follow += Math.max(-step, Math.min(step, goal - this.follow))
    if (positionAt(positions, scene.selected, scene.time, this.scratch)) {
      this.lastTarget.x = this.scratch.x
      this.lastTarget.y = this.scratch.y
    }
    const eased = this.follow * this.follow * (3 - 2 * this.follow)
    const view = makeView(this.shape, width, height, eased, this.lastTarget)

    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
    context.fillStyle = COLOUR.background
    context.fillRect(0, 0, width, height)
    this.drawTrack(view, eased)
    this.drawTrail(view, scene)

    const order = orderAt(race, scene.time)
    this.labels.startFrame(width < SMALL_MAP_WIDTH)
    for (const car of order) {
      const visible = this.isOnTrack(car, scene.time) && positionAt(positions, car, scene.time, this.scratch)
      const point = this.screen[car]!
      if (visible) {
        toScreen(view, this.scratch, point)
        this.labels.block(point.x, point.y)
      } else {
        point.x = NaN
        point.y = NaN
      }
    }

    context.font = FONT
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    // The selected cars claim their label spots first, then the rest from the front.
    const first = [scene.selected, scene.rival]
    const rest = order.filter((car) => !first.includes(car))
    for (const car of [...first, ...rest]) this.drawLabel(car, scene)
    // Dots go on top of label lines, back of the field first so the leader ends on top.
    for (const car of rest.reverse()) this.drawDot(car, scene)
    this.drawDot(scene.rival, scene)
    this.drawDot(scene.selected, scene)

    return this.follow !== goal
  }

  /** The car closest to a point on the canvas, or null if none is near. */
  carAt(x: number, y: number): number | null {
    let nearest: number | null = null
    let distance = CLICK_DISTANCE
    this.screen.forEach((point, car) => {
      const away = Math.hypot(point.x - x, point.y - y)
      if (away < distance) {
        distance = away
        nearest = car
      }
    })
    return nearest
  }

  private isOnTrack(car: number, time: number): boolean {
    const { retiredAt } = this.data.race.drivers[car]!
    return retiredAt === null || time < retiredAt + SHOW_RETIRED_SECONDS
  }

  private drawTrack(view: View, zoom: number): void {
    const { context, pixelRatio } = this
    const roadWidth = 9 + zoom * 9
    context.save()
    context.transform(view.a, view.b, view.c, view.d, view.e, view.f)
    context.lineJoin = 'round'
    context.strokeStyle = COLOUR.edge
    context.lineWidth = (roadWidth + 2) / view.scale
    context.stroke(this.path)
    context.strokeStyle = COLOUR.road
    context.lineWidth = roadWidth / view.scale
    context.stroke(this.path)
    context.restore()

    // The start line, drawn across the first stretch of the lap.
    const [start, next] = this.data.race.track
    if (!start || !next) return
    const from = { x: 0, y: 0 }
    const to = { x: 0, y: 0 }
    toScreen(view, { x: start[0], y: start[1] }, from)
    toScreen(view, { x: next[0], y: next[1] }, to)
    const length = Math.hypot(to.x - from.x, to.y - from.y) || 1
    const acrossX = (-(to.y - from.y) / length) * (roadWidth / 2 + 4)
    const acrossY = ((to.x - from.x) / length) * (roadWidth / 2 + 4)
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
    context.strokeStyle = COLOUR.text
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(from.x - acrossX, from.y - acrossY)
    context.lineTo(from.x + acrossX, from.y + acrossY)
    context.stroke()
  }

  private drawTrail(view: View, scene: Scene): void {
    const { context, scratch } = this
    const driver = this.data.race.drivers[scene.selected]!
    if (hasRetired(driver, scene.time)) return
    context.strokeStyle = driver.colour
    context.lineWidth = 5
    context.lineCap = 'butt'
    let previous: Point | null = null
    for (let i = 0; i <= TRAIL_STEPS; i++) {
      const time = scene.time - TRAIL_SECONDS * (1 - i / TRAIL_STEPS)
      if (!positionAt(this.data.positions, scene.selected, time, scratch)) {
        previous = null
        continue
      }
      const point = { x: 0, y: 0 }
      toScreen(view, scratch, point)
      if (previous) {
        context.globalAlpha = (i / TRAIL_STEPS) * 0.9
        context.beginPath()
        context.moveTo(previous.x, previous.y)
        context.lineTo(point.x, point.y)
        context.stroke()
      }
      previous = point
    }
    context.globalAlpha = 1
  }

  private drawLabel(car: number, scene: Scene): void {
    const { context } = this
    const point = this.screen[car]!
    if (!this.isInside(point)) return
    const isImportant = car === scene.selected || car === scene.rival
    const spot = this.labels.place(car, point.x, point.y, this.width, this.height, isImportant)
    if (!spot) return
    const driver = this.data.race.drivers[car]!
    const retired = hasRetired(driver, scene.time)

    context.strokeStyle = COLOUR.edge
    context.lineWidth = 1
    context.beginPath()
    context.moveTo(point.x, point.y)
    context.lineTo(spot.x, spot.y)
    context.stroke()

    const isSelected = car === scene.selected
    context.fillStyle = isSelected ? COLOUR.text : COLOUR.background
    context.fillRect(spot.x - LABEL_WIDTH / 2, spot.y - LABEL_HEIGHT / 2, LABEL_WIDTH, LABEL_HEIGHT)
    context.fillStyle = isSelected ? COLOUR.background : retired ? COLOUR.muted : COLOUR.text
    context.fillText(driver.code, spot.x, spot.y + 1)
  }

  private drawDot(car: number, scene: Scene): void {
    const { context } = this
    const point = this.screen[car]!
    if (!this.isInside(point)) return
    const driver = this.data.race.drivers[car]!
    const highlighted = car === scene.selected || car === scene.rival
    const radius = car === scene.selected ? 7.5 : 6

    context.beginPath()
    context.arc(point.x, point.y, radius, 0, Math.PI * 2)
    if (hasRetired(driver, scene.time)) {
      // Hollow, so a stopped car doesn't look like it is still racing.
      context.fillStyle = COLOUR.background
      context.fill()
      context.strokeStyle = driver.colour
      context.lineWidth = 2
      context.stroke()
      return
    }
    context.fillStyle = driver.colour
    context.fill()
    // A ring keeps overlapping dots apart, and a light one marks the two compared cars.
    context.strokeStyle = highlighted ? COLOUR.text : COLOUR.background
    context.lineWidth = highlighted ? 2 : 1.5
    context.stroke()
  }

  /** False for cars with no position too, because comparing with NaN is false. */
  private isInside({ x, y }: Point): boolean {
    return x > -10 && y > -10 && x < this.width + 10 && y < this.height + 10
  }
}

/** Curves through the middle of each segment, so corners look round when zoomed in. */
function smoothLoop(track: [number, number][]): Path2D {
  const path = new Path2D()
  track.forEach(([x, y], index) => {
    const [nextX, nextY] = track[(index + 1) % track.length]!
    const middleX = (x + nextX) / 2
    const middleY = (y + nextY) / 2
    if (index === 0) path.moveTo(middleX, middleY)
    else path.quadraticCurveTo(x, y, middleX, middleY)
  })
  const [x, y] = track[0]!
  const [nextX, nextY] = track[1]!
  path.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2)
  path.closePath()
  return path
}
