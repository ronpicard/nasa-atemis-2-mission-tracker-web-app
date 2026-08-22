import { describe, expect, it } from 'vitest'
import { sunDirectionFromEarth } from './sunDirection'

describe('sunDirectionFromEarth', () => {
  it('returns a unit vector', () => {
    const v = sunDirectionFromEarth(new Date('2026-04-01T17:00:00.000Z'))
    expect(v.length()).toBeCloseTo(1, 8)
  })

  it('changes over a half-year', () => {
    const spring = sunDirectionFromEarth(new Date('2026-03-20T12:00:00.000Z'))
    const autumn = sunDirectionFromEarth(new Date('2026-09-22T12:00:00.000Z'))
    expect(spring.distanceTo(autumn)).toBeGreaterThan(1)
  })

  it('is deterministic for the same instant', () => {
    const t = new Date('2026-07-04T00:00:00.000Z')
    expect(sunDirectionFromEarth(t).equals(sunDirectionFromEarth(t))).toBe(true)
  })
})
