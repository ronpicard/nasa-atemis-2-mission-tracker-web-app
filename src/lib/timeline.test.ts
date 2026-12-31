import { describe, expect, it } from 'vitest'
import { noseAt } from './attitude'
import { MissionClock } from './clock'
import { EVENTS, PHASES, SOURCES, eventIndexAt, nextEvent, phaseAt, previousEvent } from './events'
import { placeLabels, type LabelBox } from './labels'
import {
  VIEWS, advance, formatDistance, formatEastern, formatMet, formatSpeed, formatUtc, guidedRate, guidedView, makeLink,
  parseLink, roughly,
} from './playback'
import { CLOSEST_APPROACH, MISSION_END } from './trajectory'
import { length } from './vec'
import { spacecraftState } from '../scene/spacecraft'

describe('events', () => {
  it('run in order from launch to splashdown, each with an https NASA source', () => {
    expect(EVENTS[0]!.t).toBe(0)
    expect(EVENTS.at(-1)!.t).toBe(MISSION_END)
    for (let i = 1; i < EVENTS.length; i++) expect(EVENTS[i]!.t, EVENTS[i]!.id).toBeGreaterThan(EVENTS[i - 1]!.t)
    expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length)
    for (const s of Object.values(SOURCES)) expect(new URL(s.href).hostname).toMatch(/\.nasa\.gov$/)
  })
  it('stepping forward and back visits every event', () => {
    let t = 0
    const seen = [0]
    for (let e = nextEvent(t); e; e = nextEvent(t)) seen.push((t = e.t))
    expect(seen).toEqual(EVENTS.map((e) => e.t))
    const back = [t]
    for (let e = previousEvent(t); e; e = previousEvent(t)) back.push((t = e.t))
    expect(back.reverse()).toEqual(seen)
  })
  it('names the current event and phase', () => {
    expect(EVENTS[eventIndexAt(CLOSEST_APPROACH)]!.id).toBe('closest')
    expect(phaseAt(0)).toBe('Launch')
    expect(phaseAt(CLOSEST_APPROACH)).toBe('Lunar flyby')
    expect(phaseAt(MISSION_END)).toBe('Splashdown')
    for (const p of PHASES) expect(phaseAt(p.start)).toBe(p.name)
  })
})

describe('playback', () => {
  it('guided pace covers the mission in about five minutes, at any frame rate', () => {
    const run = (dt: number) => {
      let t = 0
      let n = 0
      while (t < MISSION_END && n < 1e5) {
        const next = advance(t, dt, 'guided')
        expect(next).toBeGreaterThan(t)
        t = next
        n++
      }
      return n * dt
    }
    expect(run(1 / 60)).toBeGreaterThan(270)
    expect(run(1 / 60)).toBeLessThan(330)
    expect(Math.abs(run(1 / 60) - run(1 / 4))).toBeLessThan(1)
  })
  it('fixed speeds are exact and stop at splashdown', () => {
    expect(advance(100, 2, 600)).toBe(1300)
    expect(advance(MISSION_END - 1, 5, 3600)).toBe(MISSION_END)
  })
  it('slows for the flyby and hurries the coast', () => {
    expect(guidedRate(CLOSEST_APPROACH)).toBeLessThan(400)
    expect(guidedRate(300_000)).toBeGreaterThan(10_000)
    expect(guidedView(0)).toBe('orion')
    expect(guidedView(300_000)).toBe('path')
    expect(guidedView(CLOSEST_APPROACH)).toBe('moon')
  })
  it('formats clocks in mission time, Eastern and UTC', () => {
    expect(formatMet(93_784)).toBe('1d 02:03:04')
    expect(formatMet(-5)).toBe('0d 00:00:00')
    expect(formatEastern(0)).toBe('Apr 1, 6:35 PM EDT')
    expect(formatUtc(0)).toBe('Apr 1, 22:35 UTC')
    expect(formatEastern(MISSION_END)).toBe('Apr 10, 8:07 PM EDT')
  })
  it('converts units', () => {
    expect(formatDistance(1609.344, 'mi')).toBe('1,000')
    expect(formatDistance(1609.344, 'km')).toBe('1,609')
    expect(formatDistance(12.34, 'km')).toBe('12.3')
    expect(formatSpeed(1, 'km')).toBe('3,600')
    expect(roughly(1234)).toBe(1200)
    expect(roughly(0)).toBe(0)
  })
  it('round-trips links and ignores bad ones', () => {
    for (const v of VIEWS) expect(parseLink(makeLink(432_330, v.id))).toEqual({ t: 432_330, view: v.id })
    expect(parseLink('#t=-5')).toEqual({ t: 0 })
    expect(parseLink('#t=1e99')).toEqual({ t: MISSION_END })
    for (const bad of ['', '#', '#t=', '#t=abc&view=nope', '#view=__proto__', '#t=NaN']) expect(parseLink(bad)).toEqual({})
  })
})

describe('MissionClock', () => {
  it('plays, pauses, stops at the end and replays', () => {
    const c = new MissionClock()
    let heard = 0
    const off = c.subscribe(() => heard++)
    expect(c.sceneView).toBe('path')
    c.tick(1)
    expect(c.t).toBe(0)
    c.toggle()
    c.tick(1)
    expect(c.t).toBeGreaterThan(5)
    expect(c.sceneView).toBe('orion')
    c.seek(MISSION_END - 1)
    c.tick(1)
    expect(c.snapshot()).toMatchObject({ t: MISSION_END, playing: false })
    c.toggle()
    expect(c.snapshot()).toMatchObject({ t: 0, playing: true })
    off()
    const before = heard
    c.pause()
    expect(heard).toBe(before)
    c.seek(-10)
    expect(c.t).toBe(0)
  })
})

describe('spacecraft', () => {
  it('drops its parts in order', () => {
    const parts = (t: number) => {
      const s = spacecraftState(t)
      return [s.boosters, s.core, s.upperStage, s.serviceModule].map(Number).join('')
    }
    expect([10, 200, 5000, 100_000, 782_000].map(parts)).toEqual(['1111', '0111', '0011', '0001', '0000'])
  })
  it('burns and opens parachutes on the timeline', () => {
    const at = (id: string) => EVENTS.find((e) => e.id === id)!.t
    expect(spacecraftState(at('tli') + 10).burn).toBe('orion')
    expect(spacecraftState(at('arb') + 10).burn).toBe('upper')
    expect(spacecraftState(300_000).burn).toBe('none')
    expect(spacecraftState(at('drogues') + 1).chutes).toBe('drogues')
    expect(spacecraftState(at('mains') + 1).chutes).toBe('mains')
    expect(spacecraftState(at('entry') + 120).plasma).toBe(1)
  })
  it('always has a usable direction', () => {
    for (let t = 0; t <= MISSION_END; t += 997) expect(length(noseAt(t))).toBeCloseTo(1, 6)
  })
})

describe('labels', () => {
  const box = (id: string, x: number, y: number): LabelBox => ({ id, x, y, width: 60, height: 20, gap: 8 })
  it('never overlap or leave the frame', () => {
    const boxes = [box('a', 100, 100), box('b', 102, 101), box('c', 98, 104), box('d', 199, 5), box('e', -10, 50)]
    const placed = placeLabels(boxes, 200, 200)
    expect(placed.has('e')).toBe(false)
    const list = [...placed.values()]
    for (const p of list) {
      expect(p.left).toBeGreaterThanOrEqual(0)
      expect(p.left + 60).toBeLessThanOrEqual(200)
      expect(p.top).toBeGreaterThanOrEqual(0)
      for (const q of list) if (p !== q) expect(Math.abs(p.left - q.left) >= 60 || Math.abs(p.top - q.top) >= 20).toBe(true)
    }
  })
  it('keeps clear of the zoom buttons', () => {
    const p = placeLabels([box('a', 120, 40)], 200, 200, [{ l: 130, t: 0, r: 200, b: 122 }]).get('a')!
    expect(p.left + 60).toBeLessThanOrEqual(130)
  })
  it('drops a label with no room instead of covering another', () => {
    expect(placeLabels([box('a', 50, 17), box('b', 50, 17)], 130, 34).size).toBe(1)
  })
})
