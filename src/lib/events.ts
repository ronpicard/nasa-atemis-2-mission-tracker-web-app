import { EARTHRISE, EARTHSET, TOTALITY_START } from './bodies'
import { CLOSEST_APPROACH, FARTHEST_POINT, MISSION_END } from './trajectory'

const met = (d: number, h: number, m: number, s = 0) => d * 86_400 + h * 3600 + m * 60 + s

/**
 * Where an event time comes from:
 *  nasa       an as-flown time published by NASA or JPL
 *  planned    a preflight NASA time; no as-flown time to the second was published
 *  trajectory worked out here from NASA's reconstructed trajectory
 */
export type TimeSource = 'nasa' | 'planned' | 'trajectory'
export type MissionEvent = {
  id: string
  t: number
  title: string
  detail: string
  time: TimeSource
  source: keyof typeof SOURCES
  major?: boolean
}

const BLOG = 'https://www.nasa.gov/blogs/missions/2026/04'
export const SOURCES = {
  horizons: { label: 'JPL Horizons, Artemis II', href: 'https://ssd.jpl.nasa.gov/horizons/' },
  bet: { label: 'NASA/JSC reconstructed trajectory', href: 'https://naif.jpl.nasa.gov/pub/naif/ARTEMIS/kernels/spk/aareadme.txt' },
  launch: { label: 'NASA launch day log', href: `${BLOG}/01/live-artemis-ii-launch-day-updates/` },
  prox: { label: 'NASA flight update', href: `${BLOG}/01/artemis-ii-flight-update-proximity-operations-complete-perigee-raise-burn-up-next/` },
  perigee: { label: 'NASA flight update', href: `${BLOG}/02/artemis-ii-flight-update-perigee-raise-burn-complete/` },
  tli: { label: 'NASA flight day 2', href: `${BLOG}/02/artemis-ii-flight-day-2-orion-completes-tli-burn-crew-begins-journey-to-the-moon/` },
  day5: { label: 'NASA flight day 5', href: `${BLOG}/05/artemis-ii-flight-day-5-correction-burn-complete/` },
  flyby: { label: 'NASA flyby log', href: `${BLOG}/06/artemis-ii-flight-day-6-lunar-flyby-updates/` },
  day9: { label: 'NASA flight day 9', href: `${BLOG}/10/artemis-ii-flight-day-9-second-return-correction-burn-complete/` },
  day10: { label: 'NASA flight day 10', href: `${BLOG}/10/artemis-ii-flight-day-10-crew-completes-final-burn-before-splashdown/` },
  entry: { label: 'NASA re-entry log', href: `${BLOG}/10/artemis-ii-flight-day-10-re-entry-live-updates/` },
} as const

export const EVENTS: readonly MissionEvent[] = [
  { id: 'launch', t: 0, title: 'Launch', major: true, time: 'nasa', source: 'launch',
    detail: 'SLS lifts off from pad 39B at Kennedy Space Center at 6:35 p.m. Eastern with four people aboard.' },
  { id: 'boosters', t: met(0, 0, 2, 9), title: 'Boosters separate', time: 'planned', source: 'launch',
    detail: 'The two solid rocket boosters burn out and fall away.' },
  { id: 'core', t: met(0, 0, 8, 14), title: 'Core stage separates', time: 'planned', source: 'launch',
    detail: 'The main engines are done. Orion is in space, still attached to its upper stage.' },
  { id: 'arrays', t: met(0, 0, 20), title: 'Solar arrays unfold', time: 'nasa', source: 'horizons',
    detail: 'Four wings open and Orion starts making its own power.' },
  { id: 'prm', t: met(0, 0, 49, 50), title: 'Perigee raise burn', time: 'nasa', source: 'horizons',
    detail: 'The upper stage lifts the low point of the orbit: 185 by 2,223 km.' },
  { id: 'arb', t: met(0, 1, 47, 57), title: 'Apogee raise burn', time: 'nasa', source: 'horizons',
    detail: 'A long burn stretches the orbit to about 70,000 km high, a day-long loop for checking out the ship.' },
  { id: 'sep', t: met(0, 3, 24, 18), title: 'Orion flies free', major: true, time: 'nasa', source: 'horizons',
    detail: 'Orion leaves its upper stage. The crew then steers by hand around it to practise close flying.' },
  { id: 'departure', t: met(0, 4, 50), title: 'Departure burn', time: 'nasa', source: 'prox',
    detail: 'Orion backs away automatically. The empty stage is sent to burn up over the Pacific.' },
  { id: 'perigee', t: met(0, 12, 55), title: 'Perigee raise by Orion', time: 'nasa', source: 'perigee',
    detail: 'Orion fires its own main engine for 43 seconds to set up the departure for the Moon.' },
  { id: 'tli', t: met(1, 1, 13, 48), title: 'Burn for the Moon', major: true, time: 'nasa', source: 'tli',
    detail: 'Translunar injection: 5 minutes 50 seconds of main engine. First crew to leave Earth orbit since 1972.' },
  { id: 'otc3', t: met(4, 4, 28, 5), title: 'Course correction', time: 'nasa', source: 'day5',
    detail: 'A 17.5 second nudge. The first two planned corrections were cancelled because the aim was already good.' },
  { id: 'soi', t: met(4, 7, 3, 32), title: "Into the Moon's pull", time: 'nasa', source: 'horizons',
    detail: "About 62,800 km from the Moon's centre, its gravity takes over from Earth's." },
  { id: 'record', t: met(4, 19, 20, 48), title: 'Farthest humans ever', major: true, time: 'nasa', source: 'flyby',
    detail: 'The crew passes the Apollo 13 record of 248,655 miles from Earth, set in 1970.' },
  { id: 'earthset', t: EARTHSET, title: 'Earthset', time: 'trajectory', source: 'flyby',
    detail: 'Earth slips behind the Moon and the radio goes quiet for about 40 minutes.' },
  { id: 'closest', t: CLOSEST_APPROACH, title: 'Closest to the Moon', major: true, time: 'trajectory', source: 'flyby',
    detail: '4,067 miles (6,545 km) above the far side.' },
  { id: 'farthest', t: FARTHEST_POINT, title: 'Farthest from Earth', time: 'trajectory', source: 'flyby',
    detail: '252,756 miles (406,771 km) away. Every kilometre from here is homeward.' },
  { id: 'earthrise', t: EARTHRISE, title: 'Earthrise', time: 'trajectory', source: 'flyby',
    detail: "Earth comes back over the Moon's edge and contact returns." },
  { id: 'eclipse', t: TOTALITY_START, title: 'Eclipse behind the Moon', time: 'trajectory', source: 'flyby',
    detail: 'The Moon covers the Sun for 54 minutes. The crew reports six meteoroid flashes on the dark surface.' },
  { id: 'soi-exit', t: met(5, 17, 47), title: "Leaving the Moon's pull", time: 'nasa', source: 'horizons',
    detail: "Earth's gravity takes over again and pulls Orion home." },
  { id: 'rtc1', t: met(6, 1, 28), title: 'Return correction 1', time: 'nasa', source: 'horizons',
    detail: 'A 15 second trim of the path home.' },
  { id: 'rtc2', t: met(8, 4, 18), title: 'Return correction 2', time: 'nasa', source: 'day9',
    detail: 'Nine seconds of thrust to line up with the Pacific.' },
  { id: 'rtc3', t: met(8, 20, 18), title: 'Return correction 3', time: 'nasa', source: 'day10',
    detail: 'Eight seconds. The last burn before entry.' },
  { id: 'smsep', t: met(9, 0, 58), title: 'Service module separates', time: 'nasa', source: 'entry',
    detail: 'The engine, tanks and solar wings are dropped. Only the crew capsule comes home.' },
  { id: 'entry', t: met(9, 1, 18), title: 'Hits the atmosphere', major: true, time: 'nasa', source: 'entry',
    detail: 'Entry begins 400,000 feet up at about 35 times the speed of sound. Hot plasma blocks the radio for minutes.' },
  { id: 'drogues', t: met(9, 1, 27, 48), title: 'Drogue parachutes', time: 'nasa', source: 'entry',
    detail: 'Two small parachutes steady the capsule at 23,400 feet.' },
  { id: 'mains', t: met(9, 1, 28, 48), title: 'Main parachutes', time: 'nasa', source: 'entry',
    detail: 'Three big parachutes open at 5,400 feet.' },
  { id: 'splash', t: MISSION_END, title: 'Splashdown', major: true, time: 'nasa', source: 'entry',
    detail: 'Orion lands in the Pacific off San Diego at 5:07 p.m. local time. All four crew members get out safely.' },
]

export type Phase = { name: string; start: number }
export const PHASES: readonly Phase[] = [
  { name: 'Launch', start: 0 },
  { name: 'Earth orbit', start: met(0, 0, 8, 14) },
  { name: 'Outbound', start: met(1, 1, 13, 48) },
  { name: 'Lunar flyby', start: met(4, 7, 3, 32) },
  { name: 'Homeward', start: met(5, 17, 47) },
  { name: 'Entry', start: met(9, 0, 58) },
]
const lastBefore = <T,>(list: readonly T[], at: (x: T) => number, t: number) => {
  let i = 0
  while (i < list.length - 1 && at(list[i + 1]!) <= t) i++
  return i
}
export const phaseAt = (t: number) =>
  t >= MISSION_END ? 'Splashdown' : PHASES[lastBefore(PHASES, (p) => p.start, t)]!.name
export const eventIndexAt = (t: number) => lastBefore(EVENTS, (e) => e.t, t + 0.5)
export const nextEvent = (t: number) => EVENTS.find((e) => e.t > t + 1)
export const previousEvent = (t: number) => EVENTS.findLast((e) => e.t < t - 1)
