import { describe, expect, it } from 'vitest'
import { groundPoint } from './bodies'
import {
  CLOSEST_APPROACH, FARTHEST_POINT, LAUNCH_PAD, MISSION_END, NASA_END, NASA_START, ORION_KNOT_TIMES, SPLASHDOWN,
  T0_MS, interpolate, minimise, orionAt, readoutAt, sourceAt,
} from './trajectory'
import { length, sub } from './vec'

const MILE = 1.609344
const utc = (iso: string) => (Date.parse(iso) - T0_MS) / 1000

describe('interpolate', () => {
  // x = t^3 is reproduced exactly by a cubic Hermite segment.
  const table = [0, 0, 1, 2, 0, 0, 0, 10, 1000, 1, 2, 300, 0, 0]
  it('is exact for a cubic, in position and velocity', () => {
    const s = interpolate(table, 4)
    expect(s.p[0]).toBeCloseTo(64, 8)
    expect(s.v[0]).toBeCloseTo(48, 8)
    expect(s.p.slice(1)).toEqual([1, 2])
  })
  it('clamps outside the table', () => {
    expect(interpolate(table, -5).p[0]).toBe(0)
    expect(interpolate(table, 99).p[0]).toBe(1000)
  })
})

describe('the flown path against figures NASA published', () => {
  it('passes the Moon at 4,067 miles, at 7:00 pm EDT on April 6', () => {
    expect(readoutAt(CLOSEST_APPROACH).moonKm / MILE).toBeCloseTo(4067, -1)
    expect(Math.abs(readoutAt(CLOSEST_APPROACH).moonKm / MILE - 4067)).toBeLessThan(2)
    expect(Math.abs(CLOSEST_APPROACH - utc('2026-04-06T23:00:00Z'))).toBeLessThan(90)
  })
  it('reaches 252,756 miles from Earth', () => {
    expect(Math.abs(readoutAt(FARTHEST_POINT).earthKm / MILE - 252_756)).toBeLessThan(2)
    expect(Math.abs(FARTHEST_POINT - utc('2026-04-06T23:02:00Z'))).toBeLessThan(240)
  })
  it('passes the Apollo 13 record of 248,655 miles at 1:56 pm EDT', () => {
    const at = utc('2026-04-06T17:56:00Z')
    expect(readoutAt(at - 120).earthKm / MILE).toBeLessThan(248_655)
    expect(readoutAt(at + 180).earthKm / MILE).toBeGreaterThan(248_655)
  })
  it('meets the atmosphere about 400,000 feet up at about 35 times the speed of sound', () => {
    expect(readoutAt(NASA_END).earthKm).toBeGreaterThan(110)
    expect(readoutAt(NASA_END).earthKm).toBeLessThan(135)
    expect(length(orionAt(NASA_END).v)).toBeGreaterThan(10.5)
    expect(length(orionAt(NASA_END).v)).toBeLessThan(11.2)
  })
})

describe('the whole mission', () => {
  it('has no jumps, including where estimates meet NASA data', () => {
    for (const t of ORION_KNOT_TIMES.slice(1, -1)) {
      const a = orionAt(t - 0.01)
      const b = orionAt(t + 0.01)
      expect(length(sub(a.p, b.p)), `position at ${t}`).toBeLessThan(0.3)
      expect(length(sub(a.v, b.v)), `velocity at ${t}`).toBeLessThan(0.01)
    }
  })
  it('stays above ground, below escape-like speeds and never moves faster than its readout', () => {
    for (let t = 1; t < MISSION_END; t += 600) {
      const r = readoutAt(t)
      expect(r.earthKm).toBeGreaterThanOrEqual(0)
      expect(r.moonKm).toBeGreaterThan(6500)
      expect(r.speedKms).toBeLessThan(11.3)
      const numeric = length(sub(orionAt(t + 0.5).p, orionAt(t - 0.5).p))
      expect(Math.abs(numeric - length(orionAt(t).v))).toBeLessThan(0.02)
    }
  })
  it('starts near pad 39B and ends in the Pacific, at rest', () => {
    expect(length(sub(orionAt(0).p, groundPoint(LAUNCH_PAD.lat, LAUNCH_PAD.lon, 0)))).toBeLessThan(0.05)
    expect(length(sub(orionAt(MISSION_END).p, groundPoint(SPLASHDOWN.lat, SPLASHDOWN.lon, MISSION_END)))).toBeLessThan(1)
    expect(readoutAt(0).speedKms).toBe(0)
    expect(readoutAt(MISSION_END)).toMatchObject({ speedKms: 0, source: 'estimated' })
  })
  it('climbs steadily from the pad, with no wobble in speed or height', () => {
    for (let t = 1; t < 494; t++) {
      expect(readoutAt(t).earthKm, `height at ${t}`).toBeGreaterThan(readoutAt(t - 1).earthKm - 0.05)
      expect(readoutAt(t).speedKms, `speed at ${t}`).toBeGreaterThan(readoutAt(t - 1).speedKms - 0.002)
    }
    expect(readoutAt(2).earthKm).toBeLessThan(0.03)
  })
  it('says which parts are estimated', () => {
    expect([0, NASA_START - 1, NASA_START, CLOSEST_APPROACH, NASA_END, NASA_END + 1].map(sourceAt)).toEqual([
      'estimated', 'estimated', 'nasa', 'nasa', 'nasa', 'estimated',
    ])
  })
})

it('minimise finds a minimum', () => {
  expect(minimise((x) => (x - 3) ** 2, 0, 10, 1e-6)).toBeCloseTo(3, 4)
})
