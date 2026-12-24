import type { Point } from '../engine/interpolate.ts'

/** A 2D transform from track coordinates to canvas pixels, in canvas order. */
export interface View {
  a: number
  b: number
  c: number
  d: number
  e: number
  f: number
  scale: number
}

export interface TrackShape {
  centre: Point
  width: number
  height: number
}

export function measureTrack(track: readonly (readonly [number, number])[]): TrackShape {
  const xs = track.map(([x]) => x)
  const ys = track.map(([, y]) => y)
  const [left, right, bottom, top] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  return { centre: { x: (left + right) / 2, y: (bottom + top) / 2 }, width: right - left, height: top - bottom }
}

const FOLLOW_ZOOM = 3.5

/**
 * Fits the track in the canvas, turned a quarter if that makes it larger.
 * `follow` runs from 0 (whole track) to 1 (close up, centred on `target`).
 */
export function makeView(
  shape: TrackShape,
  width: number,
  height: number,
  follow: number,
  target: Point,
): View {
  // Leaves room around the track for the driver codes.
  const paddingX = Math.min(70, width * 0.06)
  const paddingY = Math.min(56, height * 0.14)
  const roomX = width - paddingX * 2
  const roomY = height - paddingY * 2
  const upright = Math.min(roomX / shape.width, roomY / shape.height)
  const turned = Math.min(roomX / shape.height, roomY / shape.width)

  const scale = Math.max(upright, turned) * FOLLOW_ZOOM ** follow
  const x = shape.centre.x + (target.x - shape.centre.x) * follow
  const y = shape.centre.y + (target.y - shape.centre.y) * follow
  // Track y points up and canvas y points down, hence the minus sign.
  const [a, b, c, d] = turned > upright ? [0, scale, scale, 0] : [scale, 0, 0, -scale]
  return { a, b, c, d, e: width / 2 - a * x - c * y, f: height / 2 - b * x - d * y, scale }
}

export function toScreen(view: View, point: Point, out: Point): void {
  const { x, y } = point
  out.x = view.a * x + view.c * y + view.e
  out.y = view.b * x + view.d * y + view.f
}
