/*
 * Cars run nose to tail, so codes drawn right beside them would pile up. Each
 * label tries a ring of spots around its car and takes the first free one. It
 * tries the spot it had last frame first, which stops labels from flickering.
 */
export const LABEL_WIDTH = 28
export const LABEL_HEIGHT = 15

const DIRECTIONS = [[0, -1], [0, 1], [1, 0], [-1, 0], [0.8, -0.8], [-0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]] as const
const DISTANCES = [19, 36, 53, 70]
const SPOTS = DISTANCES.flatMap((distance) => DIRECTIONS.map(([x, y]) => ({ x: x * distance, y: y * distance })))

export class LabelLayout {
  private lastSpot: number[] = []
  private takenX: number[] = []
  private takenY: number[] = []

  /** How many spots a label may try. A small map only gets the ones right beside the car. */
  private spots = SPOTS.length

  startFrame(isSmall = false): void {
    this.spots = isSmall ? DIRECTIONS.length : SPOTS.length
    this.takenX.length = 0
    this.takenY.length = 0
  }

  /** Reserves space for a car's dot so labels don't cover it. */
  block(x: number, y: number): void {
    this.takenX.push(x)
    this.takenY.push(y)
  }

  /** Finds a free spot for a car's label. Null when every spot is taken. */
  place(
    car: number, x: number, y: number, width: number, height: number, isImportant = false,
  ): { x: number; y: number } | null {
    const limit = isImportant ? SPOTS.length : this.spots
    const last = Math.min(this.lastSpot[car] ?? 0, limit - 1)
    for (let attempt = -1; attempt < limit; attempt++) {
      const index = attempt < 0 ? last : attempt
      const spot = { x: x + SPOTS[index]!.x, y: y + SPOTS[index]!.y }
      if (!this.isFree(spot.x, spot.y, width, height)) continue
      this.lastSpot[car] = index
      this.block(spot.x, spot.y)
      return spot
    }
    return null
  }

  private isFree(x: number, y: number, width: number, height: number): boolean {
    if (x < LABEL_WIDTH / 2 || y < LABEL_HEIGHT / 2 || x > width - LABEL_WIDTH / 2 || y > height - LABEL_HEIGHT / 2) {
      return false
    }
    for (let i = 0; i < this.takenX.length; i++) {
      // Dots reserve the same box as labels, a little generous but cheaper than two sizes.
      if (Math.abs(this.takenX[i]! - x) < LABEL_WIDTH && Math.abs(this.takenY[i]! - y) < LABEL_HEIGHT) return false
    }
    return true
  }
}
