import * as THREE from 'three'

/**
 * Orion and its rocket, built from simple shapes at real size: metres, nose along +Y,
 * origin at the crew module's heat shield. Overall sizes follow NASA's published figures;
 * the surface detail is illustrative.
 */
const mat = (color: number, roughness = 0.6, metalness = 0.15, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')
  if (c) draw(c)
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

const cylinder = (rTop: number, rBottom: number, h: number, y: number, m: THREE.Material, seg = 48, open = false) => {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, seg, 1, open), m)
  mesh.position.y = y
  return mesh
}
const lathe = (points: [number, number][], m: THREE.Material, seg = 64) =>
  new THREE.Mesh(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), seg), m)

function nozzle(r: number, h: number, y: number) {
  const m = mat(0x4a4643, 0.45, 0.5, { side: THREE.DoubleSide })
  const mesh = lathe([[r * 0.28, 0], [r * 0.42, -h * 0.25], [r * 0.72, -h * 0.6], [r, -h]], m, 32)
  mesh.position.y = y
  return mesh
}

/** Additive exhaust cone. */
export function plume(r: number, length: number, color: number, y: number) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { color: { value: new THREE.Color(color) }, power: { value: 1 } },
    vertexShader: 'varying float k; varying vec3 n; varying vec3 e; void main(){ k=uv.y; n=normalize(normalMatrix*normal); vec4 q=modelViewMatrix*vec4(position,1.); e=normalize(-q.xyz); gl_Position=projectionMatrix*q; }',
    fragmentShader: 'uniform vec3 color; uniform float power; varying float k; varying vec3 n; varying vec3 e; void main(){ float f=abs(dot(normalize(n),normalize(e))); gl_FragColor=vec4(mix(color,vec3(1.),pow(k,6.)*.9)*pow(k,2.)*f*power*.95,1.); }',
  })
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 2.6, length, 32, 1, true), m)
  mesh.position.y = y - length / 2
  mesh.userData = { top: y, length }
  return mesh
}

function crewModule() {
  const g = new THREE.Group()
  const tiles = canvasTexture(1024, 256, (c) => {
    c.fillStyle = '#c3c6ca'
    c.fillRect(0, 0, 1024, 256)
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 64; x++) {
        const v = 178 + ((x * 37 + y * 91 + ((x * y) % 7) * 13) % 34)
        c.fillStyle = `rgb(${v},${v + 1},${v + 4})`
        c.fillRect(x * 16 + 1, y * 16 + 1, 14, 14)
      }
  })
  const blocks = canvasTexture(1024, 256, (c) => {
    c.fillStyle = '#3d2c20'
    c.fillRect(0, 0, 1024, 256)
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 32; x++) {
        const v = (x * 53 + y * 29 + ((x * y) % 5) * 17) % 26
        c.fillStyle = `rgb(${112 + v},${84 + v},${62 + v})`
        c.fillRect(x * 32 + 2, y * 32 + 2, 28, 28)
      }
  })
  const shell = lathe([[2.51, 0], [2.42, 0.22], [0.98, 2.62], [0.9, 2.82]], mat(0xffffff, 0.42, 0.25, { map: tiles }))
  const shield = lathe([[0, -0.62], [0.9, -0.54], [1.75, -0.32], [2.3, -0.12], [2.51, 0]], mat(0xffffff, 0.95, 0, { map: blocks }))
  g.add(shell, shield)
  g.add(cylinder(0.9, 0.9, 0.12, 2.86, mat(0x8d9094, 0.5, 0.4)))
  g.add(cylinder(0.62, 0.68, 0.45, 3.1, mat(0xb8bcc2, 0.4, 0.4)))
  g.add(cylinder(0.5, 0.5, 0.06, 3.34, mat(0x2a2d31, 0.6, 0.3)))
  const slope = Math.atan2(2.42 - 0.98, 2.62 - 0.22)
  const onSide = (mesh: THREE.Mesh, angle: number, y: number, lift = 0.03) => {
    const r = 2.42 - ((y - 0.22) / 2.4) * 1.44 + lift
    const holder = new THREE.Group()
    mesh.rotation.x = -slope
    mesh.position.set(0, y, r)
    holder.rotation.y = angle
    holder.add(mesh)
    g.add(holder)
  }
  const glass = mat(0x0b1018, 0.12, 0.6)
  const frame = mat(0x50555c, 0.5, 0.4)
  for (const [a, w] of [[-0.42, 0.42], [-0.14, 0.34], [0.14, 0.34], [0.42, 0.42]] as const) {
    onSide(new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.56, 0.05), frame), a, 1.5, 0.02)
    onSide(new THREE.Mesh(new THREE.BoxGeometry(w, 0.44, 0.05), glass), a, 1.5, 0.05)
  }
  onSide(new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.05, 0.04), frame), Math.PI, 1.05, 0.02)
  onSide(new THREE.Mesh(new THREE.CircleGeometry(0.17, 24), glass), Math.PI, 1.2, 0.06)
  for (let i = 0; i < 6; i++) onSide(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.05), glass), 0.75 + i * 0.95, 0.5, 0.02)
  return g
}

function serviceModule() {
  const g = new THREE.Group()
  const white = mat(0xe9e9e6, 0.55, 0.05)
  const foil = mat(0xa7a9a8, 0.4, 0.45)
  g.add(cylinder(2.53, 2.5, 1.15, -0.65, white))
  g.add(cylinder(2.5, 2.05, 0.35, -1.4, foil))
  const panels = canvasTexture(1024, 256, (c) => {
    c.fillStyle = '#d9dad8'
    c.fillRect(0, 0, 1024, 256)
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? '#f3f3f0' : '#b9b4a4'
      c.fillRect(i * 128 + 5, 8, 118, 240)
      c.strokeStyle = '#8f9190'
      for (let k = 1; k < 6; k++) c.strokeRect(i * 128 + 5, 8, 118, k * 40)
    }
  })
  g.add(cylinder(2.05, 2.05, 2.5, -2.8, mat(0xffffff, 0.5, 0.12, { map: panels })))
  g.add(cylinder(2.05, 1.8, 0.2, -4.15, foil))
  g.add(nozzle(0.62, 1.25, -4.15))
  for (let i = 0; i < 8; i++) {
    const n = nozzle(0.14, 0.32, -4.2)
    const a = (Math.floor(i / 2) * Math.PI) / 2 + (i % 2 ? 0.2 : -0.2)
    n.position.x = Math.sin(a) * 1.45
    n.position.z = Math.cos(a) * 1.45
    g.add(n)
  }
  for (let i = 0; i < 6; i++) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.24), foil)
    const a = (i * Math.PI) / 3 + 0.26
    pod.position.set(Math.sin(a) * 2.14, -3.5, Math.cos(a) * 2.14)
    pod.rotation.y = a
    g.add(pod)
  }
  return g
}

function solarWings() {
  const cells = canvasTexture(256, 256, (c) => {
    c.fillStyle = '#8c94a3'
    c.fillRect(0, 0, 256, 256)
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        c.fillStyle = (x + y) % 2 ? '#15204a' : '#1a2858'
        c.fillRect(x * 32 + 1, y * 32 + 1, 30, 30)
      }
  })
  const front = mat(0xffffff, 0.3, 0.35, { map: cells, side: THREE.BackSide, emissive: 0xffffff, emissiveMap: cells, emissiveIntensity: 0.35 })
  const back = mat(0xc4b493, 0.7, 0.05, { side: THREE.FrontSide, emissive: 0xc4b493, emissiveIntensity: 0.1 })
  const strut = mat(0xc9ccd0, 0.5, 0.4)
  const g = new THREE.Group()
  const wings: THREE.Group[] = []
  for (let i = 0; i < 4; i++) {
    const wing = new THREE.Group()
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.3, 8), strut)
    boom.rotation.z = Math.PI / 2
    boom.position.x = 0.5
    wing.add(boom)
    for (let k = 0; k < 3; k++) {
      const geo = new THREE.PlaneGeometry(1.95, 2.05)
      geo.rotateX(-Math.PI / 2)
      for (const m of [front, back]) {
        const p = new THREE.Mesh(geo, m)
        p.position.x = 2.1 + k * 2.02
        wing.add(p)
      }
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 2.1), strut)
      edge.position.x = 1.1 + k * 2.02
      wing.add(edge)
    }
    const holder = new THREE.Group()
    holder.rotation.y = (i * Math.PI) / 2 + Math.PI / 4
    holder.position.y = -3.7
    wing.position.x = 2
    holder.add(wing)
    wings.push(wing)
    g.add(holder)
  }
  return { group: g, wings }
}

function upperStage() {
  const g = new THREE.Group()
  g.add(cylinder(2.5, 2.6, 1.3, -5.1, mat(0xeeeeea, 0.6, 0.05), 48, true))
  g.add(cylinder(2.55, 2.55, 5.6, -8.6, mat(0xc98a4a, 0.85, 0)))
  g.add(cylinder(2.56, 2.56, 0.5, -5.9, mat(0xeeeeea, 0.6, 0.05)))
  g.add(cylinder(1.7, 1.7, 2.3, -13, mat(0xe2e0da, 0.7, 0.05)))
  for (let i = 0; i < 12; i++) {
    const s = cylinder(0.05, 0.05, 1.9, -11.9, mat(0xaeb2b8, 0.5, 0.4), 6)
    const a = (i * Math.PI) / 6
    s.position.x = Math.sin(a) * 2.05
    s.position.z = Math.cos(a) * 2.05
    g.add(s)
  }
  g.add(nozzle(1.05, 2.3, -14.2))
  return g
}

function launchStack() {
  const g = new THREE.Group()
  const white = mat(0xf1f1ee, 0.6, 0.03)
  const orange = mat(0xc8662a, 0.85, 0)
  // Launch abort tower and fairing over the capsule.
  g.add(lathe([[2.62, -0.4], [2.6, 0.4], [1.7, 3.2], [0.75, 6], [0.46, 7.4], [0.46, 13.6], [0.2, 14.8], [0, 15]], white))
  g.add(cylinder(2.62, 2.62, 4.6, -2.7, white))
  const core = new THREE.Group()
  core.add(cylinder(2.62, 4.2, 9.5, -9.75, white))
  core.add(cylinder(4.2, 4.2, 61, -45, orange))
  core.add(cylinder(4.22, 4.22, 2.4, -34, mat(0xb4551f, 0.9, 0)))
  core.add(cylinder(4.2, 4.5, 3, -77, mat(0xb4551f, 0.9, 0)))
  for (let i = 0; i < 4; i++) {
    const n = nozzle(1.2, 3.2, -78)
    n.position.x = i % 2 ? 2.2 : -2.2
    n.position.z = i < 2 ? 2.2 : -2.2
    core.add(n)
  }
  const coreFlame = plume(3, 95, 0x8fb4ff, -81)
  core.add(coreFlame)
  const boosters = new THREE.Group()
  for (const side of [-1, 1]) {
    const b = new THREE.Group()
    b.add(cylinder(1.85, 1.85, 46, -54, white))
    b.add(lathe([[1.85, -31], [1.3, -27.6], [0.5, -25.2], [0, -24.8]], white, 32))
    for (const y of [-40, -48, -56, -64, -72]) b.add(cylinder(1.88, 1.88, 0.35, y, mat(0x9a9c9e, 0.6, 0.1), 32))
    b.add(cylinder(1.85, 2.5, 3, -78.4, white))
    b.add(plume(2.1, 150, 0xffa04a, -80))
    b.position.x = side * 6.1
    boosters.add(b)
  }
  g.add(core, boosters)
  return { group: g, core, boosters }
}

function parachutes() {
  const cloth = canvasTexture(512, 128, (c) => {
    for (let i = 0; i < 16; i++) {
      c.fillStyle = i % 2 ? '#f4f1ea' : '#e2622a'
      c.fillRect(i * 32, 0, 32, 128)
    }
  })
  const lineMat = new THREE.LineBasicMaterial({ color: 0xdedbd2, transparent: true, opacity: 0.6 })
  const canopy = (r: number, drop: number) => {
    const g = new THREE.Group()
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(r, 48, 16, 0, Math.PI * 2, 0, Math.PI * 0.42),
      mat(0xffffff, 0.9, 0, { map: cloth, side: THREE.DoubleSide }),
    )
    const rim = r * Math.sin(Math.PI * 0.42)
    const y = r * Math.cos(Math.PI * 0.42)
    const pts: number[] = []
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8
      pts.push(Math.cos(a) * rim, y, Math.sin(a) * rim, 0, -drop, 0)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    g.add(dome, new THREE.LineSegments(geo, lineMat))
    return g
  }
  const set = (n: number, r: number, drop: number, lean: number) => {
    const g = new THREE.Group()
    for (let i = 0; i < n; i++) {
      const tilt = new THREE.Group()
      const c = canopy(r, drop)
      c.position.y = drop
      tilt.add(c)
      tilt.rotation.order = 'YXZ'
      tilt.rotation.y = (i / n) * Math.PI * 2
      tilt.rotation.x = lean
      g.add(tilt)
    }
    g.position.y = 3
    return g
  }
  return { drogues: set(2, 3.4, 24, 0.13), mains: set(3, 17, 62, 0.27) }
}

export type SpacecraftState = {
  boosters: boolean
  core: boolean
  upperStage: boolean
  serviceModule: boolean
  /** Solar wing deployment, 0 to 1. */
  wings: number
  burn: 'none' | 'upper' | 'orion'
  chutes: 'none' | 'drogues' | 'mains'
  plasma: number
}

/** What the vehicle looks like at a mission time. Burn lengths match the event list where published. */
export function spacecraftState(t: number): SpacecraftState {
  const upper = (t > 2990 && t < 3020) || (t > 6477 && t < 7595)
  const orion = (t > 46_500 && t < 46_543) || (t > 90_828 && t < 91_178) || (t > 361_685 && t < 361_703)
  const entry = t - 782_292
  return {
    boosters: t < 129,
    core: t < 494,
    upperStage: t < 12_258,
    serviceModule: t < 781_080,
    wings: Math.min(1, Math.max(0, (t - 1080) / 120)),
    burn: upper ? 'upper' : orion ? 'orion' : 'none',
    chutes: t >= 783_120 || t < 782_868 ? 'none' : t < 782_928 ? 'drogues' : 'mains',
    plasma: Math.max(0, Math.min(1, (entry - 40) / 40)) * Math.max(0, Math.min(1, (420 - entry) / 120)),
  }
}
/** Rough size in metres, for framing. */
export function spacecraftSize(t: number) {
  const s = spacecraftState(t)
  if (s.core) return { size: 100, centre: -33 }
  if (s.chutes === 'mains') return { size: 88, centre: 34 }
  if (s.chutes === 'drogues') return { size: 36, centre: 13 }
  if (!s.serviceModule) return { size: 7.5, centre: 1 }
  return s.upperStage ? { size: 24, centre: -6 } : { size: 17, centre: -2 }
}

export class Spacecraft {
  readonly group = new THREE.Group()
  private sm = serviceModule()
  private solar = solarWings()
  private upper = upperStage()
  private stack = launchStack()
  private chutes = parachutes()
  private upperPlume = plume(0.9, 22, 0x86a8ff, -16.4)
  private orionPlume = plume(0.5, 11, 0xffc890, -5.3)
  private glow: THREE.Mesh
  private capsule = crewModule()

  constructor() {
    this.glow = new THREE.Mesh(
      new THREE.SphereGeometry(3.6, 48, 24),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
        uniforms: { power: { value: 0 } },
        vertexShader: 'varying float h; varying vec3 n; varying vec3 e; void main(){ h=position.y; n=normalize(normalMatrix*normal); vec4 q=modelViewMatrix*vec4(position,1.); e=normalize(-q.xyz); gl_Position=projectionMatrix*q; }',
        fragmentShader: 'uniform float power; varying float h; varying vec3 n; varying vec3 e; void main(){ float f=pow(abs(dot(normalize(n),normalize(e))),1.5); float k=smoothstep(4.,-3.,h); gl_FragColor=vec4(mix(vec3(1.,.35,.12),vec3(1.,.8,.6),k*k)*f*k*power*1.5,1.); }',
      }),
    )
    this.glow.scale.set(1, 1.5, 1)
    this.glow.position.y = 1.6
    this.group.add(this.capsule, this.sm, this.solar.group, this.upper, this.stack.group,
      this.chutes.drogues, this.chutes.mains, this.upperPlume, this.orionPlume, this.glow)
  }

  update(t: number) {
    const s = spacecraftState(t)
    this.stack.group.visible = s.core
    this.stack.boosters.visible = s.boosters
    this.capsule.visible = !s.core
    this.upper.visible = s.upperStage && !s.core
    this.sm.visible = s.serviceModule && !s.core
    this.solar.group.visible = s.serviceModule && !s.core && s.wings > 0
    for (const w of this.solar.wings) {
      w.rotation.z = (1 - s.wings) * -1.5
      w.scale.x = 0.3 + 0.7 * s.wings
    }
    this.upperPlume.visible = s.burn === 'upper'
    this.orionPlume.visible = s.burn === 'orion'
    this.chutes.drogues.visible = s.chutes === 'drogues'
    this.chutes.mains.visible = s.chutes === 'mains'
    this.glow.visible = s.plasma > 0
    ;(this.glow.material as THREE.ShaderMaterial).uniforms.power!.value = s.plasma
    const lit = t > 0
    // The ground is in the way at first, so the flames grow as the rocket rises.
    const grow = Math.min(1, 0.03 + (t / 9) ** 2)
    this.stack.group.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.ShaderMaterial) {
        o.visible = lit
        o.scale.y = grow
        o.position.y = o.userData.top - (o.userData.length * grow) / 2
      }
    })
  }
}
