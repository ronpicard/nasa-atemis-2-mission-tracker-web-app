import { describe, expect, it } from 'vitest'
import {
  KSC_39B,
  PACIFIC_SPLASHDOWN_NOMINAL,
  latLonToUnitYUp,
  markerDirectionOnEarth,
} from './earthSurface'

describe('latLonToUnitYUp', () => {
  it('maps equator lon 0° to +X', () => {
    const v = latLonToUnitYUp(0, 0)
    expect(v.x).toBeCloseTo(1, 10)
    expect(v.y).toBeCloseTo(0, 10)
    expect(v.z).toBeCloseTo(0, 10)
    expect(v.length()).toBeCloseTo(1, 10)
  })

  it('maps north pole to +Y', () => {
    const v = latLonToUnitYUp(90, 0)
    expect(v.x).toBeCloseTo(0, 10)
    expect(v.y).toBeCloseTo(1, 10)
    expect(v.z).toBeCloseTo(0, 10)
  })

  it('maps equator lon 90°E to +Z', () => {
    const v = latLonToUnitYUp(0, 90)
    expect(v.x).toBeCloseTo(0, 10)
    expect(v.y).toBeCloseTo(0, 10)
    expect(v.z).toBeCloseTo(1, 10)
  })
})

describe('markerDirectionOnEarth', () => {
  it('returns a unit vector after texture yaw offset', () => {
    const v = markerDirectionOnEarth(KSC_39B.lat, KSC_39B.lon)
    expect(v.length()).toBeCloseTo(1, 8)
  })

  it('places KSC and Pacific splashdown at different directions', () => {
    const a = markerDirectionOnEarth(KSC_39B.lat, KSC_39B.lon)
    const b = markerDirectionOnEarth(
      PACIFIC_SPLASHDOWN_NOMINAL.lat,
      PACIFIC_SPLASHDOWN_NOMINAL.lon,
    )
    expect(a.distanceTo(b)).toBeGreaterThan(0.2)
  })
})
