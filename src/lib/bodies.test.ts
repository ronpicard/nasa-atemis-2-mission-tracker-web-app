import { describe, expect, it } from 'vitest'
import {
  EARTHRISE, EARTHSET, TOTALITY_END, TOTALITY_START, coveredFraction, earthRotation, groundPoint, hiddenFraction,
  moonLatLon, sunlightAt,
} from './bodies'
import { CLOSEST_APPROACH, T0_MS, moonAt } from './trajectory'
import { length, scale } from './vec'

const utc = (iso: string) => (Date.parse(iso) - T0_MS) / 1000

describe('coveredFraction', () => {
  it('handles apart, inside, equal and half-covered discs', () => {
    expect(coveredFraction(1, 1, 3)).toBe(0)
    expect(coveredFraction(1, 2, 0.5)).toBe(1)
    expect(coveredFraction(2, 1, 0)).toBe(0.25)
    // Two unit discs one radius apart share 2π/3 − √3/2.
    expect(coveredFraction(1, 1, 1)).toBeCloseTo((2 * Math.PI) / 3 / Math.PI - Math.sqrt(3) / 2 / Math.PI, 10)
  })
})

describe('Earth', () => {
  it('turns once per sidereal day', () => {
    const turn = earthRotation(86_164.0989) - earthRotation(0)
    expect(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))).toBeLessThan(1e-5)
  })
  it('puts ground points on the ellipsoid', () => {
    expect(length(groundPoint(0, 50, 0))).toBeCloseTo(6378.137, 3)
    expect(length(groundPoint(90, 0, 0))).toBeCloseTo(6356.75, 1)
  })
})

describe('Moon', () => {
  // JPL Horizons sub-observer latitude and longitude for Earth's centre.
  it.each([
    ['2026-04-02T00:00:00Z', 3.683, 4.068],
    ['2026-04-05T00:00:00Z', 6.344, 1.578],
    ['2026-04-08T00:00:00Z', 6.48, -2.045],
  ])('faces Earth the way Horizons says on %s', (iso, lat, lon) => {
    const t = utc(iso)
    const here = moonLatLon(scale(moonAt(t).p, -1), t)
    expect(Math.abs(here.lat - lat)).toBeLessThan(0.03)
    expect(Math.abs(here.lon - lon)).toBeLessThan(0.03)
  })
})

describe('what the Moon hides from Orion', () => {
  it('hides Earth around closest approach', () => {
    expect(EARTHSET).toBeLessThan(CLOSEST_APPROACH)
    expect(EARTHRISE).toBeGreaterThan(CLOSEST_APPROACH)
    expect(hiddenFraction('earth', 'moon', (EARTHSET + EARTHRISE) / 2)).toBe(1)
    expect(hiddenFraction('earth', 'moon', EARTHSET - 600)).toBe(0)
    // NASA's log: Earthset 6:41 pm and Earthrise 7:24 pm EDT, to the minute and for a different edge.
    expect(Math.abs(EARTHSET - utc('2026-04-06T22:41:00Z'))).toBeLessThan(300)
    expect(Math.abs(EARTHRISE - utc('2026-04-06T23:24:00Z'))).toBeLessThan(300)
  })
  it('hides the Sun for nearly 54 minutes from 8:35 pm EDT', () => {
    expect(Math.abs((TOTALITY_END - TOTALITY_START) / 60 - 54)).toBeLessThan(1)
    expect(Math.abs(TOTALITY_START - utc('2026-04-07T00:35:00Z'))).toBeLessThan(60)
    expect(sunlightAt((TOTALITY_START + TOTALITY_END) / 2)).toBe(0)
    expect(sunlightAt(300_000)).toBe(1)
  })
})
