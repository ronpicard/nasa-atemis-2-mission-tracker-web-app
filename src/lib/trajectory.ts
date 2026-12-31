import data from '../data/trajectory.json'
import { cross, length, sub, type Vec3 } from './vec'

/** Launch: 2026-04-01 22:35:12 UTC (JPL Horizons). Mission times are seconds after this. */
export const T0_MS = Date.parse(data.t0)
export const MISSION_END = data.end
/** NASA/JSC reconstructed states cover this span; outside it this app estimates. */
export const NASA_START = data.nasaStart
export const NASA_END = data.nasaEnd
export const RAW_STATE_COUNT = data.rawStates
export const SPLASHDOWN = data.splashdown
export const LAUNCH_PAD = { lat: 28.6272, lon: -80.6208 }

export const EARTH_RADIUS_KM = 6378.137
export const MOON_RADIUS_KM = 1737.4
export const SUN_RADIUS_KM = 695_700
const EARTH_FLATTENING = 1 / 298.257
const EARTH_SPIN: Vec3 = [0, 0, 7.292115e-5]
const SPEED_OF_LIGHT_KMS = 299_792.458

export type State = { p: Vec3; v: Vec3 }
const STRIDE = 7

/** Cubic Hermite interpolation of a flat [t, x, y, z, vx, vy, vz, ...] table. Clamps at both ends. */
export function interpolate(table: readonly number[], time: number): State {
  const n = table.length / STRIDE
  const t = Math.min(table[(n - 1) * STRIDE]!, Math.max(table[0]!, time))
  let lo = 0
  let hi = n - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (table[mid * STRIDE]! <= t) lo = mid
    else hi = mid
  }
  const a = lo * STRIDE
  const b = hi * STRIDE
  const h = table[b]! - table[a]!
  const s = (t - table[a]!) / h
  const s2 = s * s
  const s3 = s2 * s
  const p: Vec3 = [0, 0, 0]
  const v: Vec3 = [0, 0, 0]
  for (let i = 0; i < 3; i++) {
    const p0 = table[a + 1 + i]!
    const v0 = table[a + 4 + i]!
    const p1 = table[b + 1 + i]!
    const v1 = table[b + 4 + i]!
    p[i] =
      (2 * s3 - 3 * s2 + 1) * p0 +
      (s3 - 2 * s2 + s) * h * v0 +
      (3 * s2 - 2 * s3) * p1 +
      (s3 - s2) * h * v1
    v[i] =
      ((6 * s2 - 6 * s) / h) * (p0 - p1) + (3 * s2 - 4 * s + 1) * v0 + (3 * s2 - 2 * s) * v1
  }
  return { p, v }
}

export const orionAt = (t: number) => interpolate(data.orion, t)
export const moonAt = (t: number) => interpolate(data.moon, t)
export const sunAt = (t: number) => interpolate(data.sun, t)
export const ORION_KNOT_TIMES: readonly number[] = data.orion.filter((_, i) => i % STRIDE === 0)

/** Radius of the reference ellipsoid below a point. */
export function earthRadiusBelow(p: Vec3) {
  const s = p[2] / length(p)
  return EARTH_RADIUS_KM * (1 - EARTH_FLATTENING * s * s)
}

export type Source = 'nasa' | 'estimated'
export const sourceAt = (t: number): Source =>
  t >= NASA_START && t <= NASA_END ? 'nasa' : 'estimated'

/** During ascent and entry, speed over the ground means more than speed relative to Earth's centre. */
export const usesGroundSpeed = (t: number) => t < 494 || t > NASA_END

export type Readout = {
  /** Height above Earth's surface, the way NASA quotes "distance from Earth". */
  earthKm: number
  /** Height above the mean lunar surface. */
  moonKm: number
  speedKms: number
  speedBasis: 'ground' | 'earth'
  moonSpeedKms: number
  lightSeconds: number
  source: Source
}

export function readoutAt(t: number): Readout {
  const orion = orionAt(t)
  const moon = moonAt(t)
  const r = length(orion.p)
  const ground = usesGroundSpeed(t)
  const velocity = ground ? sub(orion.v, cross(EARTH_SPIN, orion.p)) : orion.v
  const earthKm = Math.max(0, r - earthRadiusBelow(orion.p))
  return {
    earthKm,
    moonKm: length(sub(orion.p, moon.p)) - MOON_RADIUS_KM,
    speedKms: t <= 0 || t >= MISSION_END ? 0 : length(velocity),
    speedBasis: ground ? 'ground' : 'earth',
    moonSpeedKms: length(sub(orion.v, moon.v)),
    lightSeconds: earthKm / SPEED_OF_LIGHT_KMS,
    source: sourceAt(t),
  }
}

/** Golden-section search for a minimum of f on [a, b]. */
export function minimise(f: (t: number) => number, a: number, b: number, tolerance = 0.5) {
  const k = (Math.sqrt(5) - 1) / 2
  while (b - a > tolerance) {
    const c = b - k * (b - a)
    const d = a + k * (b - a)
    if (f(c) < f(d)) b = d
    else a = c
  }
  return (a + b) / 2
}

const DAY = 86_400
/** Both extremes are found in the trajectory itself, not typed in. */
export const CLOSEST_APPROACH = minimise((t) => readoutAt(t).moonKm, 4.8 * DAY, 5.2 * DAY)
export const FARTHEST_POINT = minimise((t) => -readoutAt(t).earthKm, 4.8 * DAY, 5.2 * DAY)
