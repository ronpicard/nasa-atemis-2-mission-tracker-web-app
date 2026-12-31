import * as THREE from 'three'
import { Line2 } from 'three/examples/jsm/lines/Line2.js'
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { dominantBody, noseAt } from '../lib/attitude'
import { earthRotation, groundPoint, hiddenFraction, moonOrientation, sunlightAt } from '../lib/bodies'
import type { MissionClock } from '../lib/clock'
import { EVENTS } from '../lib/events'
import { placeLabels, type LabelBox } from '../lib/labels'
import type { SceneView } from '../lib/playback'
import {
  CLOSEST_APPROACH, EARTH_RADIUS_KM, FARTHEST_POINT, LAUNCH_PAD, MISSION_END, MOON_RADIUS_KM, NASA_END,
  NASA_START, ORION_KNOT_TIMES, SPLASHDOWN, earthRadiusBelow, moonAt, orionAt, readoutAt, sunAt,
} from '../lib/trajectory'
import { add, angleBetween, cross, dot, length, mix, scale, sub, unit, type Vec3 } from '../lib/vec'
import { UNIT, makeEarth, makeMoon, makeStars, makeSun } from './bodies3d'
import { Spacecraft, spacecraftSize } from './spacecraft'

const RAD = Math.PI / 180
const FOV = 40
const TRAVELLED = 0xff8a3c
const AHEAD = 0x5f7390
const ESTIMATED = 0xf3d36b
const HOMEWARD = 500_000

type Frame = { target: Vec3; forward: Vec3; up: Vec3; distance: number; fov: number; yaw: number; pitch: number; min: number; max: number }
type Look = { yaw: number; pitch: number; zoom: number }
type Path = { times: number[]; ahead: Line2; done: Line2; group: THREE.Group }

/** Rotate v about a unit axis. */
const rotate = (v: Vec3, axis: Vec3, a: number): Vec3 =>
  add(add(scale(v, Math.cos(a)), cross(axis, v), Math.sin(a)), axis, dot(axis, v) * (1 - Math.cos(a)))
const v3 = (p: Vec3) => new THREE.Vector3(p[0], p[1], p[2])
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))

const FAR_DIR = unit(orionAt(FARTHEST_POINT).p)
/** Normal of the plane the trip was flown in. */
const PLANE = unit(cross(orionAt(3 * 86_400).p, orionAt(7.5 * 86_400).p))
const FLAT = unit(cross(PLANE, FAR_DIR))

export class MissionScene {
  private renderer: THREE.WebGLRenderer
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 4000)
  private backdrop = new THREE.Scene()
  private far = new THREE.Scene()
  private near = new THREE.Scene()
  private earth
  private moon
  private stars: THREE.Points | null = null
  private sun = makeSun()
  private farSun = new THREE.DirectionalLight(0xffffff, 3.4)
  private nearSun = new THREE.DirectionalLight(0xfffaf0, 3.6)
  private bounce = new THREE.DirectionalLight(0x9fc0ff, 0.4)
  private fill = new THREE.AmbientLight(0xb8c8e6, 0.32)
  private craft = new Spacecraft()
  private ground: THREE.Mesh
  private pad = new THREE.Group()
  private marker: THREE.Points
  private dots: THREE.Points
  private earthPath: Path
  private returnPath: Path
  private moonPath: Path
  private moonTrack: Line2
  private meeting: Line2
  private lines: LineMaterial[] = []
  private labels = new Map<string, HTMLElement>()
  private looks = new Map<SceneView, Look>()
  private forward: Vec3 | null = null
  private up: Vec3 | null = null
  private smoothedFov = FOV
  private lastView: SceneView | null = null
  private lastT = -1
  private lastDrawn = ''
  private dirty = true
  private settling = false
  private raf = 0
  private then = performance.now()
  private width = 1
  private height = 1
  private disposed = false
  private textures: THREE.Texture[] = []

  private canvas: HTMLCanvasElement
  private labelHost: HTMLElement
  private clock: MissionClock

  constructor(canvas: HTMLCanvasElement, labelHost: HTMLElement, clock: MissionClock, onReady: () => void) {
    this.canvas = canvas
    this.labelHost = labelHost
    this.clock = clock
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.autoClear = false
    this.renderer.setClearColor(0x05070b)
    const small = Math.min(window.innerWidth, window.innerHeight) < 700 || this.renderer.capabilities.maxTextureSize < 4096
    const size = small ? '2k' : '4k'
    const manager = new THREE.LoadingManager(() => {
      this.dirty = true
      onReady()
    })
    const loader = new THREE.TextureLoader(manager)
    const load = (name: string, colour = true) => {
      const t = loader.load(`${import.meta.env.BASE_URL}textures/${name}.webp`, () => { this.dirty = true })
      if (colour) t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
      this.textures.push(t)
      return t
    }
    this.earth = makeEarth(load(`earth-${size}`), load('earth-night-2k'))
    this.moon = makeMoon(load(`moon-${size}`), load('moon-height', false))
    this.far.add(this.earth.group, this.moon, this.farSun, this.farSun.target, new THREE.AmbientLight(0x9db4d8, 0.09))
    this.backdrop.add(this.sun)

    this.earthPath = this.makePath(this.sampleTimes(0, MISSION_END, false), (t) => orionAt(t).p)
    this.returnPath = this.makePath(this.sampleTimes(HOMEWARD, MISSION_END, false), (t) => orionAt(t).p)
    this.moonPath = this.makePath(
      this.sampleTimes(CLOSEST_APPROACH - 70 * 3600, CLOSEST_APPROACH + 70 * 3600, true),
      (t) => sub(orionAt(t).p, moonAt(t).p),
    )
    const track: number[] = []
    for (let t = 0; t <= MISSION_END; t += 7200) track.push(...scale(moonAt(t).p, UNIT))
    this.moonTrack = this.line(track, 0x39434f, 1.2)
    // Where the Moon will be when Orion gets there.
    const ring: number[] = []
    const there = moonAt(CLOSEST_APPROACH).p
    for (let k = 0; k <= 64; k++) {
      const a = (k / 64) * 2 * Math.PI
      ring.push(...scale(add(there, add(scale(FAR_DIR, Math.cos(a)), FLAT, Math.sin(a)), MOON_RADIUS_KM * 3), UNIT))
    }
    this.meeting = this.line(ring, 0xaab4c2, 1.4)
    this.far.add(this.earthPath.group, this.returnPath.group, this.moonPath.group, this.moonTrack, this.meeting)

    const point = (positions: number[], colour: number, px: number) => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { ratio: { value: 1 }, colour: { value: new THREE.Color(colour) } },
        vertexShader: `uniform float ratio; void main(){ gl_PointSize=${px.toFixed(1)}*ratio; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: 'uniform vec3 colour; void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard; gl_FragColor=vec4(mix(vec3(.02,.03,.05),colour,smoothstep(.78,.66,d)),1.); }',
      })
      const p = new THREE.Points(g, m)
      p.frustumCulled = false
      return p
    }
    this.dots = point(EVENTS.filter((e) => e.t > 80_000 && e.t < 780_000).flatMap((e) => scale(orionAt(e.t).p, UNIT)), 0xd6dde6, 7)
    this.marker = point([0, 0, 0], 0xffffff, 13)
    this.dots.renderOrder = 2
    this.marker.renderOrder = 3
    this.far.add(this.dots, this.marker)

    this.ground = new THREE.Mesh(
      new THREE.CircleGeometry(90_000, 96),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { near: { value: new THREE.Color() }, sky: { value: new THREE.Color() }, fade: { value: 1 }, water: { value: 0 }, shift: { value: new THREE.Vector2() } },
        vertexShader: 'varying vec2 p; varying vec3 w; void main(){ p=position.xy; vec4 q=modelViewMatrix*vec4(position,1.); w=q.xyz; gl_Position=projectionMatrix*q; }',
        fragmentShader: `uniform vec3 near; uniform vec3 sky; uniform float fade; uniform float water; uniform vec2 shift; varying vec2 p; varying vec3 w;
          float h(vec2 q){ return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5); }
          float n(vec2 q){ vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
          void main(){ float d=length(w); vec2 q=p+shift; float far=1.-exp(-d/22000.);
            float s=mix(n(q*.004)*.6+n(q*.02)*.4, n(q*vec2(.35,.12))*.55+n(q*vec2(.9,.33))*.45, water);
            float detail=(s-.5)*mix(.5,.35,water)*exp(-d/mix(9000.,900.,water));
            vec3 c=mix(near*(1.+detail*1.6),sky,far); gl_FragColor=vec4(c,fade*(1.-smoothstep(70000.,90000.,length(p))));
            #include <colorspace_fragment>
          }`,
      }),
    )
    this.ground.renderOrder = -1 // Behind the flames, which are see-through too.
    const concrete = new THREE.MeshStandardMaterial({ color: 0x8b8880, roughness: 1 })
    const steel = new THREE.MeshStandardMaterial({ color: 0x596069, roughness: 0.8 })
    const slab = new THREE.Mesh(new THREE.BoxGeometry(110, 100, 4), concrete)
    slab.position.z = 2
    this.pad.add(slab)
    // Lattice launch tower: four legs, a deck every nine metres and braces between them.
    const beam = (a: Vec3, b: Vec3, w: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, w, length(sub(b, a))), steel)
      m.position.copy(v3(mix(a, b, 0.5)))
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), v3(unit(sub(b, a))))
      this.pad.add(m)
    }
    const corners = [[-26, -6], [-14, -6], [-14, 6], [-26, 6]] as const
    corners.forEach(([x, y], i) => {
      const [x2, y2] = corners[(i + 1) % 4]!
      beam([x, y, 4], [x, y, 112], 1.1)
      for (let z = 4; z < 112; z += 9) {
        beam([x, y, z + 9], [x2, y2, z + 9], 0.7)
        beam([x, y, z], [x2, y2, z + 9], 0.45)
      }
    })
    this.near.add(this.craft.group, this.nearSun, this.nearSun.target, this.bounce, this.bounce.target, this.fill, this.ground, this.pad)

    for (const [id, text] of [['orion', 'Orion'], ['moon', 'Moon'], ['earth', 'Earth'], ['meeting', 'Moon on April 6'], ['pad', 'Kennedy Space Center'], ['splash', 'Splashdown (estimated)']] as const) {
      const el = document.createElement('span')
      el.className = `scene-label scene-label-${id}`
      el.textContent = text
      this.labelHost.append(el)
      this.labels.set(id, el)
    }
    void fetch(`${import.meta.env.BASE_URL}data/stars.json`)
      .then((r) => (r.ok ? (r.json() as Promise<number[]>) : []))
      .then((data) => {
        if (this.disposed || !data.length) return
        this.stars = makeStars(data)
        this.backdrop.add(this.stars)
        this.dirty = true
      })
      .catch(() => undefined) // The sky is decoration: no stars is fine.
    this.resize()
    this.raf = requestAnimationFrame(this.loop)
  }

  // ------------------------------------------------------------ building blocks
  private line(positions: number[], colour: number, width: number) {
    const g = new LineGeometry()
    g.setPositions(positions)
    const m = new LineMaterial({ color: colour, linewidth: width, transparent: true, depthWrite: false })
    this.lines.push(m)
    const l = new Line2(g, m)
    l.frustumCulled = false
    return l
  }

  /** More points where the path bends. */
  private sampleTimes(from: number, to: number, aroundMoon: boolean) {
    const velocity = (t: number) => (aroundMoon ? sub(orionAt(t).v, moonAt(t).v) : orionAt(t).v)
    const knots = [from, ...ORION_KNOT_TIMES.filter((t) => t > from && t < to), to]
    const out: number[] = []
    for (let i = 0; i < knots.length - 1; i++) {
      const a = knots[i]!
      const b = knots[i + 1]!
      const n = clamp(Math.ceil(Math.max(angleBetween(velocity(a), velocity(b)) / (1.5 * RAD), (b - a) / 7200)), 1, 40)
      for (let k = 0; k < n; k++) out.push(a + ((b - a) * k) / n)
    }
    out.push(to)
    return out
  }

  private makePath(times: number[], at: (t: number) => Vec3): Path {
    const positions = times.flatMap((t) => scale(at(t), UNIT))
    const colours = times.flatMap((t) => new THREE.Color(t >= NASA_START && t <= NASA_END ? TRAVELLED : ESTIMATED).toArray())
    const ahead = this.line(positions, AHEAD, 1.6)
    const done = this.line(positions, 0xffffff, 2.8)
    done.geometry.setColors(colours)
    done.material.vertexColors = true
    done.renderOrder = 1
    const group = new THREE.Group()
    group.add(ahead, done)
    return { times, ahead, done, group }
  }

  // ------------------------------------------------------------ camera
  private look(view: SceneView): Look {
    let l = this.looks.get(view)
    if (!l) this.looks.set(view, (l = { yaw: 0, pitch: 0, zoom: 1 }))
    return l
  }
  drag(dx: number, dy: number) {
    const view = this.clock.sceneView
    const l = this.look(view)
    const k = (view === 'window' ? -this.smoothedFov / 60 : 1) * (3 / Math.max(300, Math.min(this.width, this.height)))
    l.yaw -= dx * k
    l.pitch = clamp(l.pitch + dy * k, -2.4, 2.4)
    this.dirty = true
  }
  zoom(factor: number) {
    const l = this.look(this.clock.sceneView)
    l.zoom = clamp(l.zoom * factor, 0.02, 40)
    this.dirty = true
  }
  resetLook() {
    this.looks.delete(this.clock.sceneView)
    this.dirty = true
  }
  isAdjusted() {
    const l = this.looks.get(this.clock.sceneView)
    return !!l && (l.yaw !== 0 || l.pitch !== 0 || l.zoom !== 1)
  }

  private frame(view: SceneView, t: number): Frame {
    const aspect = this.width / this.height
    const narrow = Math.max(1, 1.25 / aspect)
    const half = Math.tan((FOV / 2) * RAD)
    const orion = orionAt(t)
    const moon = moonAt(t).p
    const sunDir = unit(sunAt(t).p)
    if (view === 'path') {
      const wide = aspect > 1
      // Earth to the left, Moon to the right; on tall screens the Moon goes on top.
      const right = wide ? FAR_DIR : scale(FLAT, -1)
      const up = wide ? FLAT : FAR_DIR
      let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity]
      for (let k = 0; k <= 120; k++) {
        const p = orionAt((MISSION_END * k) / 120).p
        x0 = Math.min(x0, dot(p, right)); x1 = Math.max(x1, dot(p, right))
        y0 = Math.min(y0, dot(p, up)); y1 = Math.max(y1, dot(p, up))
      }
      // Leave room for the opening message on tall screens.
      if (!wide && !this.clock.started) y0 -= 0.8 * (y1 - y0)
      const fit = Math.max((y1 - y0 + 60_000) / (2 * half), (x1 - x0 + (wide ? 150_000 : 70_000)) / (2 * half * aspect))
      // Same on short, wide screens: slide the path up, clear of the text.
      const slide = wide && !this.clock.started && this.height < 460 ? 0.27 * 2 * half * fit : 0
      return {
        target: add(scale(right, (x0 + x1) / 2), up, (y0 + y1) / 2 - slide), forward: scale(PLANE, -1), up,
        distance: fit, fov: FOV, yaw: 0, pitch: wide ? -0.2 : -0.1, min: 15_000, max: 1_600_000,
      }
    }
    if (view === 'earth') {
      const r = length(orion.p)
      const out = unit(orion.p)
      const c = unit([...rotate(out, [0, 0, 1], -0.55).slice(0, 2), out[2] * 0.6] as Vec3)
      return {
        target: [0, 0, 0], forward: scale(c, -1), up: [0, 0, 1], distance: clamp(r * 2.7, 21_000, 220_000) * narrow,
        fov: FOV, yaw: 0, pitch: 0, min: 7200, max: 1_600_000,
      }
    }
    if (view === 'moon') {
      const away = unit(moon)
      const c = unit(mix(away, sunDir, 0.42))
      const gap = length(sub(orion.p, moon))
      const reach = clamp(gap * 1.75, 17_000, 60_000)
      // Shift the aim towards Orion while it is close, so both stay in the picture.
      const lean = 0.36 * clamp((60_000 - gap) / 30_000, 0, 1)
      return {
        target: mix(moon, orion.p, lean), forward: scale(c, -1), up: PLANE, distance: reach * narrow, fov: FOV, yaw: 0, pitch: 0.18,
        min: 2300, max: 900_000,
      }
    }
    const body = dominantBody(t)
    const toBody = body === 'moon' ? sub(moon, orion.p) : scale(orion.p, -1)
    if (view === 'window') {
      const angular = 2 * Math.asin(Math.min(1, (body === 'moon' ? MOON_RADIUS_KM : EARTH_RADIUS_KM) / length(toBody)))
      return {
        target: orion.p, forward: unit(toBody), up: PLANE, distance: 0,
        fov: clamp((angular / RAD) * 1.7 * Math.min(1.5, narrow), 5, 75), yaw: 0, pitch: 0, min: 0, max: 0,
      }
    }
    // Beside Orion. Close to Earth the ground is down; in deep space a planet stays in the background.
    const { size } = spacecraftSize(t)
    const local = readoutAt(t).earthKm < 3500 || t > 779_000
    const tall = local && (t < 494 || t > 782_868)
    const fit = (size * (tall ? 0.72 : 0.66)) / half
    const distance = (tall ? Math.max(fit, (size * 0.3) / (half * aspect)) : fit * Math.max(1, 1.05 / aspect)) / 1000
    if (local) {
      const up = unit(orion.p)
      let side = unit(cross(up, unit(orion.v)))
      if (dot(side, sunDir) > 0) side = scale(side, -1)
      return { target: orion.p, forward: side, up, distance, fov: FOV, yaw: 0.5, pitch: tall ? 0.03 : 0.2, min: 0.006, max: 5 }
    }
    const halfWide = Math.atan(half * aspect)
    return {
      target: orion.p, forward: unit(toBody), up: PLANE, distance, fov: FOV,
      yaw: Math.min(0.36, halfWide * 0.62), pitch: 0.2, min: 0.006, max: 5,
    }
  }

  // ------------------------------------------------------------ frame loop
  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop)
    const dt = Math.min(0.25, (now - this.then) / 1000)
    this.then = now
    this.clock.tick(dt)
    const view = this.clock.sceneView
    const key = `${this.clock.t}|${view}`
    if (!this.dirty && !this.settling && key === this.lastDrawn) return
    this.lastDrawn = key
    this.dirty = false
    this.draw(view, this.clock.t, dt)
  }

  private draw(view: SceneView, t: number, dt: number) {
    const frame = this.frame(view, t)
    const jumped = view !== this.lastView || Math.abs(t - this.lastT) > 30_000
    this.lastView = view
    this.lastT = t
    const k = jumped ? 1 : 1 - Math.exp(-dt * 5)
    this.forward = this.forward && k < 1 ? unit(mix(this.forward, frame.forward, k)) : frame.forward
    this.up = this.up && k < 1 ? unit(mix(this.up, frame.up, k)) : frame.up
    this.smoothedFov = k < 1 ? this.smoothedFov + (frame.fov - this.smoothedFov) * k : frame.fov
    this.settling = angleBetween(this.forward, frame.forward) > 0.002 || Math.abs(this.smoothedFov - frame.fov) > 0.05

    // Basis: the user's look offsets turn the camera around the target (or in place, at the window).
    const look = this.look(view)
    let f = this.forward
    let u = unit(sub(this.up, scale(f, dot(this.up, f))))
    f = rotate(f, u, frame.yaw + look.yaw)
    const r0 = unit(cross(f, u))
    const pitch = -(frame.pitch + look.pitch)
    f = rotate(f, r0, pitch)
    u = rotate(u, r0, pitch)
    const distance = frame.max ? clamp(frame.distance / look.zoom, frame.min, frame.max) : 0
    const cam = add(frame.target, f, -distance)
    const floor = earthRadiusBelow(cam) + 0.0015
    if (length(cam) < floor) {
      const lifted = scale(unit(cam), floor)
      cam[0] = lifted[0]; cam[1] = lifted[1]; cam[2] = lifted[2]
    }
    const camera = this.camera
    camera.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(v3(r0), v3(u), v3(scale(f, -1))))
    camera.fov = clamp(frame.max ? this.smoothedFov : this.smoothedFov / look.zoom, 1.5, 100)

    // Sky
    const orion = orionAt(t)
    const moon = moonAt(t).p
    const sun = sunAt(t).p
    const sunDir = unit(sub(sun, cam))
    const altitude = readoutAt(t).earthKm
    const showCraft = view === 'orion'
    const day = clamp(dot(unit(orion.p), sunDir) * 5 + 0.3, 0, 1)
    const air = (showCraft || view === 'window' ? Math.exp(-altitude / 11) : 0) * day
    const sky = new THREE.Color(0x05070b).lerp(new THREE.Color(0x7fb2e6), air)
    const r = this.renderer
    const ratio = r.getPixelRatio()
    r.setClearColor(sky)
    r.clear()
    camera.position.set(0, 0, 0)
    camera.near = 1
    camera.far = 400
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    if (this.stars) {
      const m = this.stars.material as THREE.ShaderMaterial
      m.uniforms.ratio!.value = ratio
      m.uniforms.fade!.value = 1 - Math.min(1, air * 3)
    }
    this.sun.position.copy(v3(sunDir)).multiplyScalar(100)
    this.sun.quaternion.copy(camera.quaternion)
    ;(this.sun.material as THREE.ShaderMaterial).uniforms.glare!.value =
      frame.max === 0 ? 1 - hiddenFraction('sun', 'moon', t) : 1
    r.render(this.backdrop, camera)

    // Planets and path, in thousands of km.
    this.earth.spin.rotation.z = earthRotation(t)
    this.earth.sun.value.copy(v3(unit(sun)))
    this.earth.air.value = clamp((length(cam) - EARTH_RADIUS_KM - 60) / 300, 0, 1)
    const o = moonOrientation(t)
    this.moon.matrix
      .makeRotationZ(o.ra + Math.PI / 2)
      .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2 - o.dec))
      .multiply(new THREE.Matrix4().makeRotationZ(o.w))
      .setPosition(v3(scale(moon, UNIT)))
    this.moon.matrixWorldNeedsUpdate = true
    this.farSun.position.copy(v3(unit(sun))).multiplyScalar(1000)
    // Near home, leave out the loops flown on day one.
    const returning = view === 'earth' && t > HOMEWARD
    this.updatePath(this.earthPath, t, orion.p, view === 'path' || (view === 'earth' && !returning))
    this.updatePath(this.returnPath, t, orion.p, returning)
    this.updatePath(this.moonPath, t, sub(orion.p, moon), view === 'moon')
    this.moonPath.group.position.copy(v3(scale(moon, UNIT)))
    this.moonTrack.visible = view === 'path'
    this.meeting.visible = view === 'path' && t < CLOSEST_APPROACH - 86_400
    this.dots.visible = view === 'path'
    this.marker.visible = !showCraft && view !== 'window'
    this.marker.position.copy(v3(scale(orion.p, UNIT)))
    for (const p of [this.dots, this.marker]) (p.material as THREE.ShaderMaterial).uniforms.ratio!.value = ratio
    const clearance = Math.min(length(cam) - earthRadiusBelow(cam), length(sub(cam, moon)) - MOON_RADIUS_KM)
    camera.position.copy(v3(scale(cam, UNIT)))
    camera.near = clamp(clearance * 0.4 * UNIT, 0.00002, 20)
    camera.far = 3000
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    if (air < 0.6 || view === 'window') r.render(this.far, camera)
    this.updateLabels(view, t, orion.p, moon, distance)

    if (showCraft) this.drawCraft(t, cam, orion.p, sunDir, altitude, sky, camera)
  }

  private updatePath(path: Path, t: number, now: Vec3, visible: boolean) {
    path.group.visible = visible
    if (!visible) return
    let i = 0
    while (i < path.times.length - 1 && path.times[i + 1]! <= t) i++
    // Bend the last travelled segment so the line ends exactly at Orion.
    const p = scale(now, UNIT)
    const geometry = path.done.geometry
    const ends = geometry.getAttribute('instanceEnd') as THREE.InterleavedBufferAttribute
    const store = ends.data.array as Float32Array
    const home = path.ahead.geometry.getAttribute('instanceEnd').array as Float32Array
    store.set(home)
    const before = path.times[0]! >= t
    if (!before && i < path.times.length - 1) store.set(p, i * 6 + 3)
    ends.data.needsUpdate = true
    geometry.instanceCount = before ? 0 : Math.min(i + 1, path.times.length - 1)
  }

  private drawCraft(t: number, cam: Vec3, orion: Vec3, sunDir: Vec3, altitude: number, sky: THREE.Color, camera: THREE.PerspectiveCamera) {
    const nose = noseAt(t)
    const { centre } = spacecraftSize(t)
    const metres = (p: Vec3) => v3(scale(sub(p, orion), 1000))
    this.craft.update(t)
    const g = this.craft.group
    // Keep one side towards the Sun so the roll stays steady.
    const x = unit(cross(nose, Math.abs(dot(nose, PLANE)) < 0.95 ? PLANE : FAR_DIR))
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(v3(x), v3(nose), v3(cross(x, nose))))
    const upright = t < 494 || t > 782_868
    const floating = t >= MISSION_END
    g.position.copy(v3(scale(nose, floating ? 0.3 : -centre)))
    if (t < 60) g.position.copy(v3(scale(nose, 47 * (1 - t / 60) - centre * (t / 60))))
    const lit = sunlightAt(t)
    this.nearSun.intensity = 3.6 * lit * (upright ? 0.8 : 1)
    this.nearSun.position.copy(v3(sunDir)).multiplyScalar(100)
    const body = dominantBody(t)
    const down = unit(body === 'moon' ? sub(moonAt(t).p, orion) : scale(orion, -1))
    const near = clamp(body === 'moon' ? MOON_RADIUS_KM / length(sub(moonAt(t).p, orion)) : EARTH_RADIUS_KM / length(orion), 0, 1)
    this.bounce.position.copy(v3(down)).multiplyScalar(100)
    this.bounce.color.set(body === 'moon' ? 0xd8d4cc : 0x9fc0ff)
    this.bounce.intensity = 1.1 * near * (0.35 + 0.65 * Math.max(0, dot(scale(down, -1), sunDir)))

    this.fill.intensity = 0.5 + 1.1 * Math.exp(-altitude / 20)
    const low = clamp((16 - altitude) / 8, 0, 1)
    this.ground.visible = low > 0
    this.pad.visible = t < 40
    if (low > 0) {
      const up = unit(orion)
      const water = t > 400_000
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), v3(up))
      const drop = -altitude * 1000 - (t < 60 ? 38 * (1 - t / 60) : 0)
      this.ground.quaternion.copy(q)
      this.ground.position.copy(v3(scale(up, drop)))
      const m = (this.ground.material as THREE.ShaderMaterial).uniforms
      m.near!.value.set(water ? 0x1d4a68 : 0x56664a)
      m.sky!.value.copy(sky)
      m.fade!.value = low
      m.water!.value = water ? 1 : 0
      if (t < 40) {
        const east = unit(cross([0, 0, 1], up))
        this.pad.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(v3(east), v3(cross(up, east)), v3(up)))
        // The estimated climb starts a little off the real pad, so stand the pad where it starts.
        const site = metres(rotate(orionAt(0).p, [0, 0, 1], earthRotation(t) - earthRotation(0)))
        const flat = site.sub(v3(up).multiplyScalar(site.dot(v3(up))))
        this.pad.position.copy(this.ground.position).add(flat)
      }
    }
    camera.position.copy(metres(cam))
    camera.near = 0.5
    camera.far = 200_000
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    this.renderer.clearDepth()
    this.renderer.render(this.near, camera)
  }

  private updateLabels(view: SceneView, t: number, orion: Vec3, moon: Vec3, distance: number) {
    const w = this.width
    const h = this.height
    const camera = this.camera
    const half = Math.tan((camera.fov / 2) * RAD)
    const boxes: LabelBox[] = []
    const want = (id: string, p: Vec3, radius: number, extra = 9) => {
      const q = v3(scale(p, UNIT))
      const away = q.distanceTo(camera.position) / UNIT
      q.project(camera)
      const px = (radius / away / half) * (h / 2)
      if (q.z > 1 || px > h * 0.15) return
      const el = this.labels.get(id)!
      boxes.push({ id, x: ((q.x + 1) / 2) * w, y: ((1 - q.y) / 2) * h, width: el.offsetWidth, height: el.offsetHeight, gap: px + extra })
    }
    const hidden = (p: Vec3) => {
      const c: Vec3 = [camera.position.x / UNIT, camera.position.y / UNIT, camera.position.z / UNIT]
      return dot(unit(p), unit(sub(c, p))) < 0.05
    }
    if (view !== 'orion' && view !== 'window') want('orion', orion, 0, 11)
    if (!(view === 'window' && hiddenFraction('earth', 'moon', t) > 0.98)) want('earth', [0, 0, 0], EARTH_RADIUS_KM)
    want('moon', moon, MOON_RADIUS_KM)
    if (this.meeting.visible) want('meeting', moonAt(CLOSEST_APPROACH).p, MOON_RADIUS_KM * 3, 16)
    if (view === 'earth' && distance < 90_000) {
      const pad = groundPoint(LAUNCH_PAD.lat, LAUNCH_PAD.lon, t)
      const end = groundPoint(SPLASHDOWN.lat, SPLASHDOWN.lon, t)
      if (t < 12_000 && !hidden(pad)) want('pad', pad, 0)
      if (t > 700_000 && !hidden(end)) want('splash', end, 0)
    }
    const blocked = [{ l: w - 70, t: 0, r: w, b: 122 }]
    if (!this.clock.started) blocked.push({ l: 0, t: h - 165, r: 380, b: h }) // The opening message.
    const placed = placeLabels(boxes, w, h, blocked)
    for (const [id, el] of this.labels) {
      const p = placed.get(id)
      el.style.opacity = p ? '1' : '0'
      if (p) el.style.transform = `translate(${p.left.toFixed(1)}px, ${p.top.toFixed(1)}px)`
    }
  }

  resize() {
    const w = Math.max(1, this.canvas.clientWidth)
    const h = Math.max(1, this.canvas.clientHeight)
    this.width = w
    this.height = h
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.dirty = true
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    for (const s of [this.backdrop, this.far, this.near])
      s.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.LineSegments) {
          o.geometry.dispose()
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) (m as THREE.Material).dispose()
        }
      })
    this.textures.forEach((t) => t.dispose())
    this.labels.forEach((el) => el.remove())
    this.renderer.dispose()
  }
}
