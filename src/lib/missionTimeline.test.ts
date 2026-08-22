import { describe, expect, it } from 'vitest'
import {
  DEFAULT_MISSION_HOURS,
  DEFAULT_T0_ISO,
  earthMoonWorldPositions,
  getMissionElapsedHours,
  getMissionT0,
  interpolateMissionState,
  trajectoryPoint,
  trajectoryPoint3D,
  trajectoryWorldPoints,
} from './missionTimeline'

describe('getMissionT0', () => {
  it('returns the default T0 when env is unset', () => {
    expect(getMissionT0().toISOString()).toBe(DEFAULT_T0_ISO)
  })
})

describe('getMissionElapsedHours', () => {
  it('returns 0 before T0', () => {
    const before = new Date(new Date(DEFAULT_T0_ISO).getTime() - 3_600_000)
    expect(getMissionElapsedHours(before)).toBe(0)
  })

  it('returns elapsed hours after T0', () => {
    const after = new Date(new Date(DEFAULT_T0_ISO).getTime() + 12 * 3_600_000)
    expect(getMissionElapsedHours(after)).toBe(12)
  })
})

describe('interpolateMissionState', () => {
  it('returns Pre-launch before MET 0', () => {
    const state = interpolateMissionState(-1)
    expect(state.phase).toBe('Pre-launch')
    expect(state.progress).toBe(0)
    expect(state.speedMph).toBe(0)
    expect(state.distEarthMi).toBe(0)
  })

  it('matches ascent keyframe at MET 0', () => {
    const state = interpolateMissionState(0)
    expect(state.phase).toBe('Ascent')
    expect(state.distEarthMi).toBe(0)
    expect(state.speedMph).toBe(0)
    expect(state.progress).toBe(0)
  })

  it('lerps between keyframes', () => {
    const state = interpolateMissionState(1)
    expect(state.distEarthMi).toBe(60)
    expect(state.speedMph).toBe(8600)
    expect(state.phase).toBe('Ascent')
  })

  it('enters Lunar vicinity near peak Earth distance', () => {
    const state = interpolateMissionState(144)
    expect(state.phase).toBe('Lunar vicinity')
    expect(state.distEarthMi).toBe(248_655)
  })

  it('marks Mission complete at end of timeline', () => {
    const state = interpolateMissionState(DEFAULT_MISSION_HOURS)
    expect(state.phase).toBe('Mission complete')
    expect(state.progress).toBe(1)
    expect(state.distEarthMi).toBe(0)
    expect(state.speedMph).toBe(0)
  })

  it('clamps geometry and progress past mission end', () => {
    const state = interpolateMissionState(DEFAULT_MISSION_HOURS + 10)
    expect(state.phase).toBe('Mission complete')
    expect(state.distEarthMi).toBe(0)
    expect(state.progress).toBe(1)
  })
})

describe('trajectoryPoint', () => {
  it('starts at Earth', () => {
    expect(trajectoryPoint(0)).toEqual({ x: 12, y: 30 })
  })

  it('ends at Earth after free-return', () => {
    expect(trajectoryPoint(1)).toEqual({ x: 12, y: 30 })
  })

  it('clamps progress outside 0–1', () => {
    expect(trajectoryPoint(-0.5)).toEqual(trajectoryPoint(0))
    expect(trajectoryPoint(1.5)).toEqual(trajectoryPoint(1))
  })

  it('passes near the Moon during the flyby window', () => {
    const midFlyby = trajectoryPoint(0.46)
    expect(midFlyby.x).toBeGreaterThan(80)
    expect(midFlyby.x).toBeLessThan(96)
  })
})

describe('trajectoryPoint3D / world helpers', () => {
  it('maps 2D progress into a 3-tuple', () => {
    const p = trajectoryPoint3D(0.5)
    expect(p).toHaveLength(3)
    expect(p.every(Number.isFinite)).toBe(true)
  })

  it('places Earth and Moon at distinct world positions', () => {
    const { earth, moon } = earthMoonWorldPositions()
    expect(earth).not.toEqual(moon)
    expect(earth[0]).toBeLessThan(moon[0])
  })

  it('samples a continuous world path', () => {
    const pts = trajectoryWorldPoints(8)
    expect(pts).toHaveLength(9)
    expect(pts[0]).toEqual(trajectoryPoint3D(0))
    expect(pts[8]).toEqual(trajectoryPoint3D(1))
  })
})
