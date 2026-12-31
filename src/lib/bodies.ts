import {
  EARTH_RADIUS_KM,
  MOON_RADIUS_KM,
  SUN_RADIUS_KM,
  T0_MS,
  earthRadiusBelow,
  minimise,
  moonAt,
  orionAt,
  sunAt,
} from './trajectory'
import { angleBetween, length, scale, sub, type Vec3 } from './vec'

const RAD = Math.PI / 180
const j2000Days = (t: number) => (T0_MS + t * 1000) / 86_400_000 + 2_440_587.5 - 2_451_545

/** Earth rotation angle (IERS 2003), radians. Precession and nutation since 2000 are ignored. */
export function earthRotation(t: number) {
  const turns = 0.779057273264 + 1.0027378119113546 * j2000Days(t)
  return 2 * Math.PI * (turns - Math.floor(turns))
}

/** A point fixed to the rotating Earth, in the inertial frame. */
export function groundPoint(lat: number, lon: number, t: number): Vec3 {
  const a = lon * RAD + earthRotation(t)
  const c = Math.cos(lat * RAD)
  const d: Vec3 = [c * Math.cos(a), c * Math.sin(a), Math.sin(lat * RAD)]
  return scale(d, earthRadiusBelow(d))
}

/** IAU lunar pole and prime meridian (WGCCRE), main terms, radians. */
export function moonOrientation(t: number) {
  const d = j2000Days(t)
  const s = (deg: number) => Math.sin(deg * RAD)
  const c = (deg: number) => Math.cos(deg * RAD)
  const e1 = 125.045 - 0.0529921 * d
  const e2 = 250.089 - 0.1059842 * d
  const e3 = 260.008 + 13.0120009 * d
  const e4 = 176.625 + 13.3407154 * d
  const e5 = 357.529 + 0.9856003 * d
  const e6 = 311.589 + 26.4057084 * d
  const ra = 269.9949 - 3.8787 * s(e1) - 0.1204 * s(e2) + 0.07 * s(e3) - 0.0172 * s(e4) + 0.0072 * s(e6)
  const dec = 66.5392 + 1.5419 * c(e1) + 0.0239 * c(e2) - 0.0278 * c(e3) + 0.0068 * c(e4)
  const w =
    38.3213 + 13.17635815 * d + 3.561 * s(e1) + 0.1208 * s(e2) - 0.0642 * s(e3) + 0.0158 * s(e4) + 0.0252 * s(e5)
  return { ra: ra * RAD, dec: dec * RAD, w: ((((w % 360) + 360) % 360) * RAD) }
}

/** Selenographic latitude and longitude (degrees) of the point below a direction from the Moon. */
export function moonLatLon(direction: Vec3, t: number) {
  const { ra, dec, w } = moonOrientation(t)
  const a = ra + Math.PI / 2
  const i = Math.PI / 2 - dec
  const x1 = direction[0] * Math.cos(a) + direction[1] * Math.sin(a)
  const y0 = -direction[0] * Math.sin(a) + direction[1] * Math.cos(a)
  const y1 = y0 * Math.cos(i) + direction[2] * Math.sin(i)
  const z1 = -y0 * Math.sin(i) + direction[2] * Math.cos(i)
  const lon = (Math.atan2(y1, x1) - w) / RAD
  return {
    lat: Math.asin(z1 / length(direction)) / RAD,
    lon: ((((lon + 180) % 360) + 360) % 360) - 180,
  }
}

/** Fraction of a disc of angular radius `a` covered by a disc of radius `b` at separation `d`. */
export function coveredFraction(a: number, b: number, d: number) {
  if (d >= a + b) return 0
  if (d <= Math.abs(a - b)) return b >= a ? 1 : (b * b) / (a * a)
  const x = (d * d + a * a - b * b) / (2 * d)
  const y = (d * d + b * b - a * a) / (2 * d)
  const area =
    a * a * Math.acos(x / a) +
    b * b * Math.acos(y / b) -
    0.5 * Math.sqrt((-d + a + b) * (d + a - b) * (d - a + b) * (d + a + b))
  return area / (Math.PI * a * a)
}

type Body = 'earth' | 'moon' | 'sun'
const RADIUS = { earth: EARTH_RADIUS_KM, moon: MOON_RADIUS_KM, sun: SUN_RADIUS_KM }
const position = (body: Body, t: number): Vec3 =>
  body === 'earth' ? [0, 0, 0] : body === 'moon' ? moonAt(t).p : sunAt(t).p

/** How much of one body's disc another hides, seen from Orion (0 to 1). */
export function hiddenFraction(target: Body, blocker: Body, t: number) {
  const from = orionAt(t).p
  const a = sub(position(target, t), from)
  const b = sub(position(blocker, t), from)
  if (length(b) > length(a)) return 0
  const angular = (body: Body, d: Vec3) => Math.asin(Math.min(1, RADIUS[body] / length(d)))
  return coveredFraction(angular(target, a), angular(blocker, b), angleBetween(a, b))
}

/** Direct sunlight reaching Orion, 0 (in shadow) to 1. */
export const sunlightAt = (t: number) =>
  (1 - hiddenFraction('sun', 'earth', t)) * (1 - hiddenFraction('sun', 'moon', t))

/** First time in [a, b] when a rising (or falling) function crosses `level`. */
function crossing(f: (t: number) => number, level: number, a: number, b: number) {
  const rising = f(b) > f(a)
  while (b - a > 0.5) {
    const m = (a + b) / 2
    if (f(m) > level === rising) b = m
    else a = m
  }
  return (a + b) / 2
}

const HOUR = 3600
const earthHidden = (t: number) => hiddenFraction('earth', 'moon', t)
const sunHidden = (t: number) => hiddenFraction('sun', 'moon', t)
const separation = (target: Body) => (t: number) => {
  const from = orionAt(t).p
  return angleBetween(sub(position(target, t), from), sub(moonAt(t).p, from))
}
const mid = {
  earth: minimise(separation('earth'), 119.5 * HOUR, 122 * HOUR),
  sun: minimise(separation('sun'), 121.5 * HOUR, 124 * HOUR),
}
/** Times the Moon hides Earth and the Sun from Orion, computed from the trajectory. */
export const EARTHSET = crossing(earthHidden, 0.999, mid.earth - HOUR, mid.earth)
export const EARTHRISE = crossing(earthHidden, 0.999, mid.earth, mid.earth + HOUR)
export const TOTALITY_START = crossing(sunHidden, 0.9999, mid.sun - HOUR, mid.sun)
export const TOTALITY_END = crossing(sunHidden, 0.9999, mid.sun, mid.sun + HOUR)
