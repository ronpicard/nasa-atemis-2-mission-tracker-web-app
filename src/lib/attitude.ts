import { moonAt, NASA_END, orionAt, sunAt } from './trajectory'
import { cross, dot, length, mix, sub, unit, type Vec3 } from './vec'

/**
 * Which way Orion's nose points. NASA has not published attitude data, so this is
 * ILLUSTRATIVE: up and along the path at launch, along the path for burns, tail to the
 * Sun while coasting (Orion's normal cruise attitude) and heat shield first at entry.
 */
const BURNS: readonly (readonly [number, number])[] = [
  [2700, 3300], [6200, 7800], [90_400, 91_500],
]
const smooth = (x: number) => {
  const s = Math.min(1, Math.max(0, x))
  return s * s * (3 - 2 * s)
}
/** Rotate one direction towards another; safe for nearly opposite directions. */
function turn(a: Vec3, b: Vec3, k: number): Vec3 {
  if (k <= 0) return a
  if (k >= 1) return b
  if (dot(a, b) > -0.98) return unit(mix(a, b, k))
  const side = unit(cross(a, Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]))
  return k < 0.5 ? unit(mix(a, side, k * 2)) : unit(mix(side, b, k * 2 - 1))
}

export function noseAt(t: number): Vec3 {
  const { p, v } = orionAt(t)
  const up = unit(p)
  const along = unit(v)
  if (t < 494) return turn(up, along, smooth((t - 15) / 300) * 0.92)
  const cruise = unit(sub(p, sunAt(t).p))
  if (t > NASA_END - 900) {
    const heatShieldFirst: Vec3 = [-along[0], -along[1], -along[2]]
    const entry = turn(cruise, heatShieldFirst, smooth((t - (NASA_END - 900)) / 300))
    return turn(entry, up, smooth((t - (NASA_END + 420)) / 80))
  }
  let burn = t < 1100 ? 1 - smooth((t - 700) / 400) : 0
  for (const [a, b] of BURNS) burn = Math.max(burn, smooth((t - a) / 200) * (1 - smooth((t - b) / 200)))
  return turn(cruise, along, burn)
}

/** The body that looks bigger from Orion, for framing shots. */
export function dominantBody(t: number): 'earth' | 'moon' {
  const { p } = orionAt(t)
  return length(sub(p, moonAt(t).p)) / 1737 < length(p) / 6378 ? 'moon' : 'earth'
}
