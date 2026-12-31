import * as THREE from 'three'
import { EARTH_RADIUS_KM, MOON_RADIUS_KM } from '../lib/trajectory'

/** Far scene unit: 1000 km. */
export const UNIT = 1 / 1000

const NOISE = `
float hash(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*noise(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.52; } return s; }`

export function makeEarth(day: THREE.Texture, night: THREE.Texture) {
  const r = EARTH_RADIUS_KM * UNIT
  const sun = { value: new THREE.Vector3(1, 0, 0) }
  const strength = { value: 1 }
  const material = new THREE.ShaderMaterial({
    uniforms: { day: { value: day }, night: { value: night }, sun },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vE; varying vec3 vO;
      void main(){ vUv=uv; vO=position/${r.toFixed(4)}; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vE=cameraPosition-w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D day; uniform sampler2D night; uniform vec3 sun; varying vec2 vUv; varying vec3 vN; varying vec3 vE; varying vec3 vO;${NOISE}
      void main(){
        vec3 n=normalize(vN), e=normalize(vE); float nl=dot(n,sun);
        vec3 c=texture2D(day,vUv).rgb;
        float sea=smoothstep(.0,.05,c.b-max(c.r,c.g*.9))*(1.-smoothstep(.12,.3,c.r));
        vec3 q=vO*vec3(2.6,4.2,2.6); q+=.9*vec3(fbm(q*1.3),fbm(q*1.3+4.),fbm(q*1.3+8.));
        float cloud=smoothstep(.55,.92,fbm(q*1.5)*.82+fbm(q*9.)*.2+.10*abs(vO.y))*.92;
        vec3 land=c*1.35+vec3(.004,.008,.018);
        land+=sea*pow(max(0.,dot(reflect(-sun,n),e)),38.)*vec3(.55,.5,.42);
        vec3 lit=mix(land,vec3(.86,.89,.93),cloud);
        float d=smoothstep(-.04,.30,nl)*(.25+.75*max(nl,0.));
        vec3 warm=mix(vec3(1.,.55,.32),vec3(1.),smoothstep(0.,.28,nl));
        vec3 col=lit*d*1.5*warm;
        col+=pow(texture2D(night,vUv).rgb,vec3(1.3))*vec3(1.3,1.05,.7)*2.2*smoothstep(.06,-.14,nl)*(1.-cloud*.75);
        float f=pow(1.-max(dot(n,e),0.),3.);
        col+=vec3(.22,.48,1.)*f*smoothstep(-.22,.45,nl)*.95;
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  })
  const globe = new THREE.Mesh(new THREE.SphereGeometry(r, 160, 96), material)
  globe.rotation.x = Math.PI / 2
  globe.scale.y = 1 - 1 / 298.257 // polar flattening
  const spin = new THREE.Group()
  spin.add(globe)
  const air = new THREE.Mesh(
    new THREE.SphereGeometry(r * 1.022, 128, 64),
    new THREE.ShaderMaterial({
      uniforms: { sun, strength }, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vN; varying vec3 vE; void main(){ vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vE=cameraPosition-w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'uniform vec3 sun; uniform float strength; varying vec3 vN; varying vec3 vE; void main(){ float k=abs(dot(normalize(vN),normalize(vE))); float a=pow(clamp(k/.2,0.,1.),2.4)*smoothstep(-.3,.4,dot(normalize(vN),sun)); gl_FragColor=vec4(vec3(.28,.55,1.)*a*.85*strength,1.); }',
    }),
  )
  const group = new THREE.Group()
  group.add(spin, air)
  return { group, spin, sun, air: strength }
}

export function makeMoon(map: THREE.Texture, height: THREE.Texture) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(MOON_RADIUS_KM * UNIT, 128, 80),
    new THREE.MeshStandardMaterial({ map, bumpMap: height, bumpScale: 1.6, roughness: 1, metalness: 0 }),
  )
  mesh.rotation.x = Math.PI / 2
  const group = new THREE.Group()
  group.add(mesh)
  group.matrixAutoUpdate = false
  return group
}

/** Real stars: [ra, dec, magnitude, B-V, ...] from the Hipparcos catalogue. */
export function makeStars(data: readonly number[]) {
  const n = Math.floor(data.length / 4)
  const position = new Float32Array(n * 3)
  const colour = new Float32Array(n * 3)
  const size = new Float32Array(n)
  const c = new THREE.Color()
  for (let i = 0; i < n; i++) {
    const [ra, dec, mag, bv] = [0, 1, 2, 3].map((k) => data[i * 4 + k]!) as [number, number, number, number]
    const a = (ra * Math.PI) / 180
    const d = (dec * Math.PI) / 180
    position.set([Math.cos(d) * Math.cos(a) * 100, Math.cos(d) * Math.sin(a) * 100, Math.sin(d) * 100], i * 3)
    const k = Math.min(1, Math.max(0, (bv + 0.2) / 1.8))
    c.setRGB(0.72 + 0.28 * Math.min(1, k * 2), 0.82 + 0.1 * (1 - Math.abs(k - 0.4)), 1 - 0.42 * k)
    c.multiplyScalar(Math.min(1, 1.15 * 10 ** (-0.13 * Math.max(0, mag - 0.5))))
    colour.set([c.r, c.g, c.b], i * 3)
    size[i] = Math.max(1.5, 4.6 - 0.55 * mag)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(position, 3))
  g.setAttribute('tint', new THREE.BufferAttribute(colour, 3))
  g.setAttribute('size', new THREE.BufferAttribute(size, 1))
  const m = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { ratio: { value: 1 }, fade: { value: 1 } },
    vertexShader: 'attribute vec3 tint; attribute float size; uniform float ratio; varying vec3 c; void main(){ c=tint; gl_PointSize=size*ratio; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform float fade; varying vec3 c; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.15,d); gl_FragColor=vec4(c*a*fade,a); }',
  })
  const points = new THREE.Points(g, m)
  points.frustumCulled = false
  return points
}

/** Sun disc at its true angular size, with glare and a faint corona. Drawn behind everything. */
export function makeSun() {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { glare: { value: 1 } },
    vertexShader: 'varying vec2 p; void main(){ p=(uv-.5)*2.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float glare; varying vec2 p; void main(){ float d=length(p)*24.; float disc=smoothstep(1.06,.94,d);
      float corona=.30*pow(max(d,1.),-2.3)*smoothstep(24.,10.,d); float g=(1.1/(d*d*.45+1.)+.05/(d*.4+1.))*glare*smoothstep(24.,8.,d);
      gl_FragColor=vec4(vec3(1.,.97,.9)*disc+vec3(.9,.93,1.)*corona+vec3(1.,.9,.74)*g,1.); }`,
  })
  const r = Math.tan((0.2665 * Math.PI) / 180) * 100 * 24
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * r, 2 * r), m)
  mesh.frustumCulled = false
  return mesh
}
