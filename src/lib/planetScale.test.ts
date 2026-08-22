import { describe, expect, it } from 'vitest'
import {
  SCENE_EARTH_RADIUS,
  SCENE_MOON_RADIUS,
  sceneRadiusForBody,
  sceneRadiusKm,
} from './planetScale'

describe('sceneRadiusKm / sceneRadiusForBody', () => {
  it('maps Earth km radius to SCENE_EARTH_RADIUS', () => {
    expect(sceneRadiusKm(6371)).toBeCloseTo(SCENE_EARTH_RADIUS, 10)
    expect(sceneRadiusForBody('Earth')).toBe(SCENE_EARTH_RADIUS)
  })

  it('scales Moon smaller than Earth', () => {
    expect(SCENE_MOON_RADIUS).toBeLessThan(SCENE_EARTH_RADIUS)
    expect(sceneRadiusForBody('Moon')).toBe(SCENE_MOON_RADIUS)
  })

  it('keeps Sun much larger than Jupiter', () => {
    expect(sceneRadiusForBody('Sun')).toBeGreaterThan(sceneRadiusForBody('Jupiter'))
  })

  it('preserves relative planet ordering', () => {
    const names = ['Mercury', 'Mars', 'Venus', 'Earth', 'Neptune', 'Uranus', 'Saturn', 'Jupiter'] as const
    const radii = names.map(sceneRadiusForBody)
    for (let i = 1; i < radii.length; i++) {
      expect(radii[i]!).toBeGreaterThan(radii[i - 1]!)
    }
  })
})
