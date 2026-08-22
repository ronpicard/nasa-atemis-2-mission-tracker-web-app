import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  formatMET,
  missionScenarioZulu,
  telemetryAtMetHours,
  fetchTelemetry,
} from './telemetrySource'
import { DEFAULT_T0_ISO } from './missionTimeline'

describe('formatMET', () => {
  it('formats sub-day MET as HH:MM:SS.cs', () => {
    expect(formatMET(1.5)).toBe('01:30:00.00')
  })

  it('includes day count for multi-day MET', () => {
    expect(formatMET(26.25)).toBe('1d 02:15:00.00')
  })

  it('clamps negative hours to zero', () => {
    expect(formatMET(-3)).toBe('00:00:00.00')
  })
})

describe('missionScenarioZulu', () => {
  it('formats T0 + MET as Zulu', () => {
    expect(missionScenarioZulu(0)).toBe('2026-04-01 17:00:00 Z')
    expect(missionScenarioZulu(24)).toBe('2026-04-02 17:00:00 Z')
  })

  it('clamps negative MET', () => {
    expect(missionScenarioZulu(-5)).toBe(missionScenarioZulu(0))
  })
})

describe('telemetryAtMetHours', () => {
  it('builds a modeled snapshot with attitude and signal', () => {
    const snap = telemetryAtMetHours(6, '2026-04-01T23:00:00.000Z')
    expect(snap.source).toBe('modeled')
    expect(snap.metHours).toBe(6)
    expect(snap.phase).toBe('Earth orbit')
    expect(snap.metFormatted).toBe(formatMET(6))
    expect(snap.missionScenarioZulu).toBe(missionScenarioZulu(6))
    expect(snap.attitudeDeg).toEqual({
      roll: expect.any(Number),
      pitch: expect.any(Number),
      yaw: expect.any(Number),
    })
    expect(snap.solarArrayPct).toBeGreaterThanOrEqual(72)
    expect(snap.solarArrayPct).toBeLessThanOrEqual(100)
    expect(snap.signal).toBe('S-band / DSN')
    expect(snap.updatedAt).toBe('2026-04-01T23:00:00.000Z')
  })

  it('forces Mission complete at or past default duration', () => {
    expect(telemetryAtMetHours(240).phase).toBe('Mission complete')
    expect(telemetryAtMetHours(300).phase).toBe('Mission complete')
  })
})

describe('fetchTelemetry', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('falls back to modeled telemetry when AROW fetch fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('network down')),
    )
    const now = new Date(new Date(DEFAULT_T0_ISO).getTime() + 6 * 3_600_000)
    const snap = await fetchTelemetry(now)
    expect(snap.source).toBe('modeled')
    expect(snap.metHours).toBe(6)
    expect(snap.phase).toBe('Earth orbit')
  })

  it('maps AROW JSON distances and velocity when available', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          mission_elapsed_time: '00:06:00.00',
          distance_from_earth_km: 1000,
          distance_from_moon_km: 380_000,
          velocity_kmh: 27_000,
          phase: 'Earth orbit',
        }),
      }),
    )
    const now = new Date(DEFAULT_T0_ISO)
    const snap = await fetchTelemetry(now)
    expect(snap.source).toBe('arow')
    expect(snap.metFormatted).toBe('00:06:00.00')
    expect(snap.distEarthMi).toBe(621)
    expect(snap.distMoonMi).toBe(236_121)
    expect(snap.speedMph).toBe(16_777)
    expect(snap.phase).toBe('Earth orbit')
  })
})
