/**
 * Builds src/data/trajectory.json and public/data/stars.json from public sources.
 *
 *   node scripts/build-mission-data.mjs
 *
 * 1. Orion, ICPS separation -> entry interface: NASA/JSC "best estimated
 *    trajectory" revF (post-flight reconstruction), as archived by NAIF/JPL.
 *    Thinned to cubic Hermite knots that stay within MAX_POS_KM / MAX_VEL_KMS
 *    of every published state vector.
 * 2. Moon and Sun: JPL Horizons geocentric ICRF vectors.
 * 3. The two ends NASA did not publish (launch -> ICPS separation, and entry
 *    interface -> splashdown) are ESTIMATED here from published event times,
 *    orbit sizes and the adjoining NASA state. They are tagged as such in the
 *    output and the app must label them.
 * 4. Stars: ESA Hipparcos catalogue, V < 6.2.
 *
 * Downloads are cached in .cache/ (not committed).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const cache = resolve(root, '.cache')
mkdirSync(cache, { recursive: true })

const T0 = Date.parse('2026-04-01T22:35:12Z') // JPL Horizons launch epoch
const MU = 398600.4418
const RE = 6378.137
const J2 = 1.08262668e-3
const OMEGA = 7.292115e-5
const MAX_POS_KM = 1
const MAX_VEL_KMS = 0.002
const ARB = 6477 // 0/01:47:57
const INSERTION = 494 // core stage separation, planned MET 00:08:14
const SPLASH = 9 * 86400 + 5520 // 9/01:32
const PAD = { lat: 28.6272, lon: -80.6208 }

const HZ =
  "https://ssd.jpl.nasa.gov/api/horizons.api?format=text&OBJ_DATA='NO'&MAKE_EPHEM='YES'&EPHEM_TYPE='VECTORS'&CENTER='500@399'&REF_PLANE='FRAME'&REF_SYSTEM='ICRF'&VEC_TABLE='2'&CSV_FORMAT='YES'&TIME_TYPE='UT'&VEC_CORR='NONE'"
const SOURCES = {
  'EM2_FODNAVBET_revF_PUBLIC.oem':
    'https://naif.jpl.nasa.gov/pub/naif/ARTEMIS/kernels/spk/EM2_FODNAVBET_revF_PUBLIC.oem',
  'horizons-moon.txt': `${HZ}&COMMAND='301'&START_TIME='2026-Apr-01%2022:00'&STOP_TIME='2026-Apr-11%2001:00'&STEP_SIZE='1h'`,
  'horizons-sun.txt': `${HZ}&COMMAND='10'&START_TIME='2026-Apr-01%2022:00'&STOP_TIME='2026-Apr-11%2022:00'&STEP_SIZE='1d'`,
  'hipparcos.csv':
    'https://gea.esac.esa.int/tap-server/tap/sync?REQUEST=doQuery&LANG=ADQL&FORMAT=csv&QUERY=' +
    encodeURIComponent('SELECT ra,de,vmag,b_v FROM public.hipparcos WHERE vmag<6.2'),
}
async function source(name) {
  const file = resolve(cache, name)
  if (!existsSync(file)) {
    const res = await fetch(SOURCES[name], { signal: AbortSignal.timeout(60_000) })
    if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`)
    writeFileSync(file, Buffer.from(await res.arrayBuffer()))
  }
  return readFileSync(file, 'utf8')
}

// ---------------------------------------------------------------- vectors
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k)
const mul = (a, k) => a.map((v) => v * k)
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a) => Math.sqrt(dot(a, a))
const unit = (a) => mul(a, 1 / len(a))
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

function hermite(a, b, t) {
  const h = b.t - a.t
  const s = (t - a.t) / h
  const s2 = s * s
  const s3 = s2 * s
  const p = [0, 1, 2].map(
    (i) =>
      (2 * s3 - 3 * s2 + 1) * a.p[i] +
      (s3 - 2 * s2 + s) * h * a.v[i] +
      (3 * s2 - 2 * s3) * b.p[i] +
      (s3 - s2) * h * b.v[i],
  )
  const v = [0, 1, 2].map(
    (i) =>
      ((6 * s2 - 6 * s) / h) * (a.p[i] - b.p[i]) +
      (3 * s2 - 4 * s + 1) * a.v[i] +
      (3 * s2 - 2 * s) * b.v[i],
  )
  return { t, p, v }
}

/** Greedy thinning: keep the longest spans that still reproduce every sample. */
function thin(rows) {
  const out = [rows[0]]
  let i = 0
  const ok = (j) => {
    for (let k = i + 1; k < j; k++) {
      const e = hermite(rows[i], rows[j], rows[k].t)
      if (len(add(e.p, rows[k].p, -1)) > MAX_POS_KM) return false
      if (len(add(e.v, rows[k].v, -1)) > MAX_VEL_KMS) return false
    }
    return true
  }
  while (i < rows.length - 1) {
    let step = 1
    while (i + step * 2 < rows.length && step < 512 && ok(i + step * 2)) step *= 2
    let lo = i + step
    let hi = Math.min(rows.length - 1, i + step * 2)
    if (hi > lo && ok(hi)) lo = hi
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (ok(mid)) lo = mid
      else hi = mid
    }
    i = lo
    out.push(rows[i])
  }
  return out
}

// ---------------------------------------------------------------- dynamics
function accel(p) {
  const r = len(p)
  const k = (1.5 * J2 * MU * RE * RE) / r ** 5
  const z = (5 * p[2] * p[2]) / (r * r)
  return [
    (-MU / r ** 3) * p[0] + k * p[0] * (z - 1),
    (-MU / r ** 3) * p[1] + k * p[1] * (z - 1),
    (-MU / r ** 3) * p[2] + k * p[2] * (z - 3),
  ]
}
function propagate(state, t, maxStep = 5) {
  let { p, v } = state
  const n = Math.max(1, Math.ceil(Math.abs(t - state.t) / maxStep))
  const h = (t - state.t) / n
  for (let i = 0; i < n; i++) {
    const k1 = accel(p)
    const p2 = add(p, v, h / 2)
    const v2 = add(v, k1, h / 2)
    const k2 = accel(p2)
    const p3 = add(p, v2, h / 2)
    const v3 = add(v, k2, h / 2)
    const k3 = accel(p3)
    const p4 = add(p, v3, h)
    const v4 = add(v, k3, h)
    const k4 = accel(p4)
    p = p.map((x, j) => x + (h / 6) * (v[j] + 2 * v2[j] + 2 * v3[j] + v4[j]))
    v = v.map((x, j) => x + (h / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]))
  }
  return { t, p, v }
}
const smooth = (x) => {
  const s = Math.min(1, Math.max(0, x))
  return s * s * s * (s * (6 * s - 15) + 10)
}
const era = (t) => {
  const d = (T0 + t * 1000) / 86400000 + 2440587.5 - 2451545
  return 2 * Math.PI * ((0.779057273264 + 1.0027378119113546 * d) % 1)
}
const radiusAt = (lat) => RE * (1 - Math.sin(lat) ** 2 / 298.257)
const rad = Math.PI / 180
function groundPoint(lat, lon, t, alt = 0) {
  const a = lon * rad + era(t)
  const r = radiusAt(lat * rad) + alt
  return [Math.cos(lat * rad) * Math.cos(a) * r, Math.cos(lat * rad) * Math.sin(a) * r, Math.sin(lat * rad) * r]
}
const latLon = (p, t) => {
  const lon = Math.atan2(p[1], p[0]) - era(t)
  return { lat: Math.asin(p[2] / len(p)) / rad, lon: ((((lon / rad + 180) % 360) + 360) % 360) - 180 }
}
/** Monotone cubic (Fritsch-Carlson) through [x, y] pairs. */
function pchip(points) {
  const n = points.length
  const d = []
  for (let i = 0; i < n - 1; i++) d.push((points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]))
  const m = points.map((_, i) =>
    i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]),
  )
  return (x) => {
    let i = 0
    while (i < n - 2 && x > points[i + 1][0]) i++
    const h = points[i + 1][0] - points[i][0]
    const s = Math.min(1, Math.max(0, (x - points[i][0]) / h))
    return (
      (2 * s ** 3 - 3 * s * s + 1) * points[i][1] +
      (s ** 3 - 2 * s * s + s) * h * m[i] +
      (3 * s * s - 2 * s ** 3) * points[i + 1][1] +
      (s ** 3 - s * s) * h * m[i + 1]
    )
  }
}
const withVelocity = (fn) => (t) => ({
  t,
  p: fn(t),
  v: mul(add(fn(t + 0.25), fn(t - 0.25), -1), 2),
})

// ---------------------------------------------------------------- 1. NASA segment
const blocks = []
for (const line of (await source('EM2_FODNAVBET_revF_PUBLIC.oem')).split('\n')) {
  if (line.startsWith('META_START')) blocks.push([])
  if (line.startsWith('COVARIANCE_START')) blocks.push(null)
  const f = line.trim().split(/\s+/)
  if (/^2026-/.test(line) && f.length >= 7 && blocks.at(-1)) {
    const n = f.slice(1, 7).map(Number)
    blocks.at(-1).push({ t: (Date.parse(`${f[0]}Z`) - T0) / 1000, p: n.slice(0, 3), v: n.slice(3) })
  }
}
const bet = blocks.filter(Boolean)
const rawCount = bet.reduce((n, b) => n + b.length, 0)
const nasa = bet.flatMap((b) => thin(b))
for (let i = 1; i < nasa.length; i++) if (nasa[i].t <= nasa[i - 1].t) throw new Error('OEM not increasing')
const first = nasa[0]
const last = nasa.at(-1)

// ---------------------------------------------------------------- 3a. launch -> ICPS separation
const planeN = unit(cross(first.p, first.v))
// 185 x 2223 km parking orbit (JPL). Its orientation and timing are not published, nor
// is the burn length, so solve for them. Fix perigee passage just before
// core stage separation, then find the orbit orientation, thrust, pitch and length of a steady burn that starts at
// ARB on the parking orbit and ends exactly on the NASA orbit.
const axis = unit(cross(cross(first.p, planeN), planeN).map((x) => -x))
const side = cross(planeN, axis)
const orbitAt = (hp, ha, tp, w) => {
  const a = RE + (hp + ha) / 2
  const e = (ha - hp) / 2 / a
  const n = Math.sqrt(MU / a ** 3)
  const px = add(mul(axis, Math.cos(w)), side, Math.sin(w))
  const py = cross(planeN, px)
  return (t) => {
    const M = n * (t - tp)
    let E = M
    for (let i = 0; i < 12; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E))
    return add(mul(px, a * (Math.cos(E) - e)), py, a * Math.sqrt(1 - e * e) * Math.sin(E))
  }
}
const TP = 330 // perigee passage, chosen so core stage separation happens near 190 km
function burn(pitch, w, thrust, duration) {
  const states = [withVelocity(orbitAt(185, 2223, TP, w))(ARB)]
  const n = 120
  const h = duration / n
  const f = (p, v) => {
    const d = unit(v)
    return add(add(accel(p), d, thrust * Math.cos(pitch)), cross(planeN, d), -thrust * Math.sin(pitch))
  }
  for (let i = 0; i < n; i++) {
    const { t, p, v } = states.at(-1)
    const k1 = f(p, v)
    const p2 = add(p, v, h / 2), v2 = add(v, k1, h / 2), k2 = f(p2, v2)
    const p3 = add(p, v2, h / 2), v3 = add(v, k2, h / 2), k3 = f(p3, v3)
    const p4 = add(p, v3, h), v4 = add(v, k3, h), k4 = f(p4, v4)
    states.push({
      t: t + h,
      p: p.map((x, j) => x + (h / 6) * (v[j] + 2 * v2[j] + 2 * v3[j] + v4[j])),
      v: v.map((x, j) => x + (h / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j])),
    })
  }
  return states
}
const miss = (x) => {
  const end = burn(...x).at(-1)
  const want = propagate(first, end.t)
  const dp = add(end.p, want.p, -1)
  const dv = add(end.v, want.v, -1)
  return [dot(dp, axis), dot(dp, side), dot(dv, axis) * 1000, dot(dv, side) * 1000]
}
function solve4(A, b) {
  const m = A.map((r, i) => [...r, b[i]])
  for (let c = 0; c < 4; c++) {
    let q = c
    for (let r = c; r < 4; r++) if (Math.abs(m[r][c]) > Math.abs(m[q][c])) q = r
    ;[m[c], m[q]] = [m[q], m[c]]
    for (let r = 0; r < 4; r++) if (r !== c) {
      const k = m[r][c] / m[c][c]
      for (let j = c; j < 5; j++) m[r][j] -= k * m[c][j]
    }
  }
  return m.map((r, i) => r[4] / r[i])
}
let burnFit = { e: Infinity }
for (const dur of [900, 1080, 1260]) for (const pitch of [-0.4, 0, 0.4]) for (let w = 0; w < 360; w += 20) {
  let x = [pitch, w * rad, 0.002, dur]
  let y = miss(x)
  let e = Math.hypot(...y)
  for (let it = 0; it < 25 && e > 1e-3; it++) {
    const d = [1e-3, 1e-3, 1e-6, 1]
    const cols = d.map((h, i) => { const z = [...x]; z[i] += h; return miss(z).map((q, j) => (q - y[j]) / h) })
    const step = solve4([0, 1, 2, 3].map((r) => cols.map((c) => c[r])), y.map((q) => -q))
    let k = 1
    let moved = false
    while (k > 0.01) {
      const z = x.map((q, i) => q + k * step[i])
      if (z[3] > 300 && z[3] < 2400 && z[2] > 0) {
        const yz = miss(z)
        if (Math.hypot(...yz) < e) { x = z; y = yz; e = Math.hypot(...yz); moved = true; break }
      }
      k /= 2
    }
    if (!moved) break
  }
  if (e < burnFit.e) burnFit = { e, x }
  if (e < 1e-3) break
}
const ARB_END = ARB + burnFit.x[3]
const parking = orbitAt(185, 2223, TP, burnFit.x[1])
const burnStates = burn(...burnFit.x)
const pad0 = groundPoint(PAD.lat, PAD.lon, 0)
const angle = (p) => {
  const q = add(p, planeN, -dot(p, planeN))
  return Math.atan2(dot(q, side), dot(q, axis))
}
const endState = withVelocity(parking)(INSERTION)
const padOff = dot(pad0, planeN)
const a0 = angle(pad0)
const TAU = 2 * Math.PI
let a1 = angle(endState.p)
while (a1 < a0) a1 += TAU
const a1dot = dot(cross(endState.p, endState.v), planeN) / len(endState.p) ** 2
const r0 = Math.sqrt(len(pad0) ** 2 - padOff ** 2)
const r1 = len(endState.p)
const r1dot = dot(endState.p, endState.v) / r1
const a0dot = (dot(cross([0, 0, OMEGA], pad0), cross(planeN, unit(pad0))) / len(pad0))
// Along the track: ride with the pad at first, gather speed slowly, then match the parking orbit.
const gain = a1 - a0 - a0dot * INSERTION
const late = ((a1dot - a0dot) * INSERTION - 2.5 * gain) / 1.5
const along = (t) => a0 + a0dot * t + (gain - late) * (t / INSERTION) ** 2.5 + late * (t / INSERTION) ** 4
const climb = pchip([[0, 0], [5, 0.0375], [10, 0.15], [20, 0.6], [60, 9], [129, 46], [200, 95], [300, 150], [494, r1 - r0]])
const ascent = (t) => {
  if (t <= 0) return groundPoint(PAD.lat, PAD.lon, 0)
  const th = along(t)
  const r = r0 + climb(t)
  const off = padOff * (1 - smooth(t / INSERTION))
  return add(add(mul(axis, r * Math.cos(th)), mul(side, r * Math.sin(th))), planeN, off)
}
const estimate1 = []
estimate1.push({ t: 0, p: pad0, v: cross([0, 0, OMEGA], pad0) }) // At rest on the pad.
for (const t of [3, 6, 10, 15]) estimate1.push(withVelocity(ascent)(t))
for (let t = 20; t < INSERTION; t += 13) estimate1.push(withVelocity(ascent)(t))
for (let t = INSERTION; t < ARB - 5; t += 60) estimate1.push(withVelocity(parking)(t))
estimate1.push(...burnStates.filter((_, i) => i % 6 === 0))
for (let t = ARB_END + 60; t < first.t - 20; t += 60) estimate1.push(propagate(first, t))

// ---------------------------------------------------------------- 3b. entry interface -> splashdown
const DOWNRANGE_KM = 1956 * 1.609344 // NASA: distance to splashdown at entry interface
const entryN = unit(cross(last.p, last.v))
// Plane fixed to the rotating Earth: rotate the target forward with the ground.
const vGround = add(last.v, cross([0, 0, OMEGA], last.p), -1)
const groundN = unit(cross(last.p, vGround))
const e0 = unit(last.p)
const e1 = cross(groundN, e0)
const T = SPLASH - last.t
const groundSpeed = dot(vGround, e1)
const alt0 = len(last.p) - radiusAt(Math.asin(last.p[2] / len(last.p)))
const hdot = dot(last.v, e0)
// NASA times: drogues 8:03 pm at 23,400 ft; mains 8:04 pm at 5,400 ft; splashdown 8:07 pm EDT.
const at = (hhmm) => (Date.parse(`2026-04-11T00:${hhmm}Z`) - T0) / 1000 - last.t
const altitude = pchip([
  [0, alt0], [15, alt0 + hdot * 15], [55, 78], [110, 62], [200, 57], [330, 46], [430, 30],
  [at('03:00'), 7.13], [at('04:00'), 1.65], [T, 0],
])
const scale = DOWNRANGE_KM / radiusAt(30 * rad)
const g = groundSpeed / len(last.p)
const downrange = pchip([
  [0, 0], [15, g * 15], [70, g * 69], [130, scale * 0.42], [200, scale * 0.63], [300, scale * 0.84],
  [400, scale * 0.955], [500, scale * 0.993], [at('03:00'), scale * 0.9995], [T, scale],
])
const entry = (t) => {
  const s = Math.min(T, Math.max(0, t - last.t))
  const th = downrange(s)
  const dir = add(mul(e0, Math.cos(th)), mul(e1, Math.sin(th)))
  const w = OMEGA * s
  const p = [dir[0] * Math.cos(w) - dir[1] * Math.sin(w), dir[0] * Math.sin(w) + dir[1] * Math.cos(w), dir[2]]
  return mul(p, radiusAt(Math.asin(p[2])) + altitude(s))
}
const estimate2 = []
for (let t = last.t + 10; t < SPLASH; t += 10) estimate2.push(withVelocity(entry)(t))
{
  const p = entry(SPLASH)
  estimate2.push({ t: SPLASH, p, v: cross([0, 0, OMEGA], p) })
}

// ---------------------------------------------------------------- 2. Moon, Sun
const vectors = (txt, stepHours) =>
  txt.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n').filter((_, i) => i % stepHours === 0).map((l) => {
    const f = l.split(',')
    const n = f.slice(2, 8).map(Number)
    return { t: ((Number(f[0]) - 2440587.5) * 86400000 - T0) / 1000, p: n.slice(0, 3), v: n.slice(3) }
  })
const moon = vectors(await source('horizons-moon.txt'), 3)
const sun = vectors(await source('horizons-sun.txt'), 1)

const flat = (rows, tp, pp, vp) =>
  rows.flatMap((k) => [+k.t.toFixed(tp), ...k.p.map((x) => +x.toFixed(pp)), ...k.v.map((x) => +x.toFixed(vp))])
const splash = latLon(estimate2.at(-1).p, SPLASH)
const out = {
  t0: new Date(T0).toISOString(),
  nasaStart: +first.t.toFixed(3),
  nasaEnd: +last.t.toFixed(3),
  end: SPLASH,
  rawStates: rawCount,
  splashdown: { lat: +splash.lat.toFixed(2), lon: +splash.lon.toFixed(2) },
  orion: flat([...estimate1, ...nasa, ...estimate2], 3, 2, 6),
  moon: flat(moon, 0, 1, 6),
  sun: flat(sun, 0, 0, 4),
}
writeFileSync(resolve(root, 'src/data/trajectory.json'), JSON.stringify(out) + '\n')

const stars = (await source('hipparcos.csv')).trim().split('\n').slice(1).flatMap((l) => {
  const [ra, de, mag, bv] = l.split(',').map(Number)
  return Number.isFinite(ra + de + mag) ? [+ra.toFixed(2), +de.toFixed(2), +mag.toFixed(1), +(bv || 0).toFixed(1)] : []
})
mkdirSync(resolve(root, 'public/data'), { recursive: true })
writeFileSync(resolve(root, 'public/data/stars.json'), JSON.stringify(stars) + '\n')

console.log({ perigeeOfHigh: Math.min(...Array.from({length:200},(_,i)=>len(propagate(first, 5800+i*10).p)))-RE, 
  rawCount, nasaKnots: nasa.length, est: [estimate1.length, estimate2.length], stars: stars.length / 4,
  burnFit, padOffPlaneKm: padOff.toFixed(1), r0, padAngle: a0 / rad, insAngle: a1 / rad,
  avgAscentSpeed: ((a1 - a0) * 6500) / INSERTION, endSpeed: len(endState.v),
  eiAlt: alt0, hdot, groundSpeed, eiLL: latLon(last.p, last.t), splash, entryPlane: entryN, r1dot,
})
