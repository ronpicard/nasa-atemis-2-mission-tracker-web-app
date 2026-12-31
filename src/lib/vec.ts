/** Small double-precision vector helpers. Positions are km in the ICRF/J2000 frame. */
export type Vec3 = [number, number, number]

export const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
  a[2] + b[2] * k,
]
export const sub = (a: Vec3, b: Vec3): Vec3 => add(a, b, -1)
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const length = (a: Vec3) => Math.sqrt(dot(a, a))
export const unit = (a: Vec3): Vec3 => scale(a, 1 / (length(a) || 1))
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
/** Angle between two directions, in radians. */
export const angleBetween = (a: Vec3, b: Vec3) => Math.atan2(length(cross(a, b)), dot(a, b))
export const mix = (a: Vec3, b: Vec3, k: number): Vec3 => add(scale(a, 1 - k), b, k)
