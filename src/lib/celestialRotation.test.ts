import { describe, expect, it } from 'vitest'
import {
  EARTH_OMEGA_RAD_S,
  EARTH_SIDEREAL_DAY_SEC,
  MOON_OMEGA_RAD_S,
  MOON_SIDEREAL_ROTATION_SEC,
  REDUCED_MOTION_SPIN_SCALE,
  siderealOmegaRadPerSec,
} from './celestialRotation'

describe('siderealOmegaRadPerSec', () => {
  it('returns 2π / period', () => {
    expect(siderealOmegaRadPerSec(2 * Math.PI)).toBeCloseTo(1, 10)
    expect(siderealOmegaRadPerSec(EARTH_SIDEREAL_DAY_SEC)).toBeCloseTo(EARTH_OMEGA_RAD_S, 12)
  })

  it('makes Moon spin slower than Earth', () => {
    expect(MOON_SIDEREAL_ROTATION_SEC).toBeGreaterThan(EARTH_SIDEREAL_DAY_SEC)
    expect(MOON_OMEGA_RAD_S).toBeLessThan(EARTH_OMEGA_RAD_S)
  })

  it('keeps reduced-motion scale in (0, 1)', () => {
    expect(REDUCED_MOTION_SPIN_SCALE).toBeGreaterThan(0)
    expect(REDUCED_MOTION_SPIN_SCALE).toBeLessThan(1)
  })
})
