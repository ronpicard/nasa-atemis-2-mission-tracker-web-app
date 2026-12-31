import { EARTHRISE, EARTHSET, TOTALITY_END, TOTALITY_START } from './bodies'
import { CLOSEST_APPROACH, MISSION_END, T0_MS } from './trajectory'

export type View = 'guided' | 'path' | 'orion' | 'moon' | 'earth' | 'window'
export type SceneView = Exclude<View, 'guided'>
export const VIEWS: readonly { id: View; label: string; hint: string }[] = [
  { id: 'guided', label: 'Guided', hint: 'Picks the best view for each moment' },
  { id: 'path', label: 'Whole path', hint: 'The full trip, to scale' },
  { id: 'orion', label: 'Follow Orion', hint: 'Fly beside the spacecraft' },
  { id: 'moon', label: 'Moon flyby', hint: 'Watch the pass from beyond the Moon' },
  { id: 'earth', label: 'Earth', hint: 'Launch, orbit and return' },
  { id: 'window', label: 'Out the window', hint: 'What was in view from Orion' },
]

export type Speed = 'guided' | number
export const SPEEDS: readonly { value: Speed; label: string }[] = [
  { value: 'guided', label: 'Guided' },
  { value: 1, label: 'Real time' },
  { value: 60, label: '1 min/s' },
  { value: 600, label: '10 min/s' },
  { value: 3600, label: '1 h/s' },
  { value: 21_600, label: '6 h/s' },
]

const HOUR = 3600
/** [mission time, mission seconds per real second]. Slow where things happen, fast on the coasts. */
const PACE: readonly (readonly [number, number])[] = [
  [0, 10], [300, 16], [520, 30], [1100, 60], [1500, 600], [5800, 900], [6400, 200], [7600, 200],
  [8600, 1200], [11_800, 300], [12_800, 300], [15_000, 4000], [84_000, 9000], [90_600, 80],
  [91_300, 80], [96_000, 6000], [120_000, 18_000], [405_000, 18_000], [CLOSEST_APPROACH - 2 * HOUR, 1800],
  [EARTHSET - 400, 90], [EARTHSET + 60, 90], [CLOSEST_APPROACH, 300], [EARTHRISE - 200, 120],
  [EARTHRISE + 240, 120], [TOTALITY_START - 400, 600], [TOTALITY_END + 300, 600],
  [TOTALITY_END + 3 * HOUR, 12_000], [600_000, 24_000], [755_000, 24_000], [780_500, 200],
  [782_300, 120], [782_500, 20], [MISSION_END, 14],
]

/** Guided speed at a mission time: log-interpolated so changes of pace feel smooth. */
export function guidedRate(t: number) {
  let i = 0
  while (i < PACE.length - 2 && PACE[i + 1]![0] <= t) i++
  const [t0, r0] = PACE[i]!
  const [t1, r1] = PACE[i + 1]!
  const k = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)))
  return Math.exp(Math.log(r0) * (1 - k) + Math.log(r1) * k)
}

/** Advance the clock by real seconds, in small steps so guided pacing cannot skip a slow part. */
export function advance(t: number, realSeconds: number, speed: Speed) {
  if (speed !== 'guided') return Math.min(MISSION_END, t + realSeconds * speed)
  let left = Math.min(realSeconds, 5)
  while (left > 0 && t < MISSION_END) {
    const step = Math.min(left, 1 / 120)
    t += guidedRate(t) * step
    left -= step
  }
  return Math.min(MISSION_END, t)
}

const DIRECTOR: readonly (readonly [number, SceneView])[] = [
  [0, 'orion'], [560, 'earth'], [1000, 'orion'], [1700, 'earth'], [11_900, 'orion'], [13_400, 'earth'],
  [90_200, 'orion'], [91_400, 'earth'], [95_000, 'path'], [CLOSEST_APPROACH - 5 * HOUR, 'moon'],
  [EARTHSET - 500, 'window'], [EARTHSET + 60, 'moon'], [EARTHRISE - 160, 'window'],
  [EARTHRISE + 280, 'moon'], [TOTALITY_START - 500, 'window'], [TOTALITY_END + 300, 'moon'],
  [TOTALITY_END + 3 * HOUR, 'path'], [779_000, 'earth'], [780_700, 'orion'], [781_800, 'earth'],
  [782_250, 'orion'],
]
export function guidedView(t: number): SceneView {
  let view = DIRECTOR[0]![1]
  for (const [start, v] of DIRECTOR) if (start <= t) view = v
  return view
}

const pad = (n: number) => String(n).padStart(2, '0')
export function formatMet(t: number) {
  const s = Math.floor(Math.max(0, t))
  return `${Math.floor(s / 86_400)}d ${pad(Math.floor(s / 3600) % 24)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`
}

const format = (timeZone: string) =>
  new Intl.DateTimeFormat('en-US', {
    timeZone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
    hourCycle: timeZone === 'UTC' ? 'h23' : 'h12',
  })
const UTC = format('UTC')
const EASTERN = format('America/New_York')
export const formatUtc = (t: number) => `${UTC.format(T0_MS + t * 1000)} UTC`
export const formatEastern = (t: number) => `${EASTERN.format(T0_MS + t * 1000)} EDT`

export type Units = 'mi' | 'km'
const KM_PER_MILE = 1.609344
export function formatDistance(km: number, units: Units) {
  const v = units === 'mi' ? km / KM_PER_MILE : km
  return v < 100 ? v.toFixed(1) : Math.round(v).toLocaleString('en-US')
}
export const formatSpeed = (kms: number, units: Units) =>
  Math.round((kms * 3600) / (units === 'mi' ? KM_PER_MILE : 1)).toLocaleString('en-US')
/** Estimated values are rounded to two figures so they do not look measured. */
export function roughly(value: number) {
  if (value <= 0) return 0
  const k = 10 ** (Math.floor(Math.log10(value)) - 1)
  return Math.round(value / k) * k
}

export type Link = { t?: number; view?: View }
/** Shareable links: #t=432330&view=moon */
export function parseLink(hash: string): Link {
  const q = new URLSearchParams(hash.replace(/^#/, ''))
  const raw = q.get('t')
  const t = raw === null || raw.trim() === '' ? NaN : Number(raw)
  const view = VIEWS.find((v) => v.id === q.get('view'))?.id
  return {
    ...(Number.isFinite(t) ? { t: Math.min(MISSION_END, Math.max(0, t)) } : {}),
    ...(view ? { view } : {}),
  }
}
export const makeLink = (t: number, view: View) => `#t=${Math.round(t)}&view=${view}`
