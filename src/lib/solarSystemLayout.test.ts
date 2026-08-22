import { describe, expect, it } from 'vitest'
import { ECLIPTIC_BODIES, initialOrbitCamera } from './solarSystemLayout'
import { SCENE_EARTH_RADIUS } from './planetScale'

describe('ECLIPTIC_BODIES', () => {
  it('lists eight non-Earth bodies', () => {
    expect(ECLIPTIC_BODIES.map((b) => b.name)).toEqual([
      'Sun',
      'Mercury',
      'Venus',
      'Mars',
      'Jupiter',
      'Saturn',
      'Uranus',
      'Neptune',
    ])
  })

  it('places inner planets toward the Sun (positive along)', () => {
    const byName = Object.fromEntries(ECLIPTIC_BODIES.map((b) => [b.name, b]))
    expect(byName.Venus!.along).toBeGreaterThan(0)
    expect(byName.Mercury!.along).toBeGreaterThan(byName.Venus!.along)
    expect(byName.Sun!.along).toBeGreaterThan(byName.Mercury!.along)
  })

  it('places outer planets on the opposition side (negative along)', () => {
    const byName = Object.fromEntries(ECLIPTIC_BODIES.map((b) => [b.name, b]))
    expect(byName.Mars!.along).toBeLessThan(0)
    expect(byName.Neptune!.along).toBeLessThan(byName.Uranus!.along)
    expect(byName.Uranus!.along).toBeLessThan(byName.Saturn!.along)
  })

  it('keeps bodies from overlapping along the ecliptic line', () => {
    const sorted = [...ECLIPTIC_BODIES].sort((a, b) => a.along - b.along)
    for (let i = 0; i < sorted.length - 1; i++) {
      const left = sorted[i]!
      const right = sorted[i + 1]!
      const leftExtent =
        left.name === 'Saturn' && left.ring
          ? left.radius * left.ring.outer
          : left.radius
      const rightExtent =
        right.name === 'Saturn' && right.ring
          ? right.radius * right.ring.outer
          : right.radius
      expect(right.along - left.along).toBeGreaterThanOrEqual(leftExtent + rightExtent)
    }
    const venus = ECLIPTIC_BODIES.find((b) => b.name === 'Venus')!
    expect(venus.along - venus.radius).toBeGreaterThan(SCENE_EARTH_RADIUS)
  })
})

describe('initialOrbitCamera', () => {
  it('returns finite camera position and target between Earth and Moon', () => {
    const earth: [number, number, number] = [-5.32, -0.28, -0.15]
    const moon: [number, number, number] = [5.32, 0.56, 0.35]
    const cam = initialOrbitCamera(earth, moon)
    expect(cam.position.every(Number.isFinite)).toBe(true)
    expect(cam.target.every(Number.isFinite)).toBe(true)
    expect(cam.target[0]).toBeCloseTo((earth[0] + moon[0]) / 2, 5)
    expect(cam.target[1]).toBeCloseTo((earth[1] + moon[1]) / 2, 5)
    expect(cam.target[2]).toBeCloseTo((earth[2] + moon[2]) / 2, 5)
  })
})
