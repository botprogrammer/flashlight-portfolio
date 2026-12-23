import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide, Mesh, Points, ShaderMaterial, Vector3, type SpotLight } from 'three';
import { canvas, random, texture } from './surfaces.ts';

/** What the lens throws: a hot centre, a faint ring from the reflector and a long soft edge. */
export function lensPattern() {
  const [c, g] = canvas(512, 512);
  g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512);
  const fall = g.createRadialGradient(256, 256, 0, 256, 256, 256);
  const stops: [number, string][] = [[0, '#ffffff'], [0.1, '#fff3dd'], [0.24, '#d9bf98'], [0.42, '#a08560'], [0.58, '#83694a'], [0.66, '#7d6345'], [0.76, '#4f3d29'], [0.88, '#1d160e'], [1, '#000000']];
  stops.forEach(([at, colour]) => fall.addColorStop(at, colour));
  g.fillStyle = fall; g.fillRect(0, 0, 512, 512);
  return texture(c);
}

const beamUniforms = () => ({
  uOrigin: { value: new Vector3() }, uAxis: { value: new Vector3(0, 0, -1) }, uCos: { value: 0.98 }, uPower: { value: 0 },
  uTime: { value: 0 }, uScale: { value: 1 }, uColor: { value: new Color('#ffd9a6') },
});

/** Motes that are invisible until the beam crosses them. All movement happens on the graphics card. */
export class Dust {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly count = 520;
  constructor() {
    const r = random(99), position = new Float32Array(this.count * 3), seed = new Float32Array(this.count);
    for (let i = 0; i < this.count; i++) {
      position.set([(r() - 0.5) * 5.4, r() * 3.1, 0.4 + r() * 4], i * 3);
      seed[i] = r();
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(position, 3));
    g.setAttribute('seed', new BufferAttribute(seed, 1));
    this.points = new Points(g, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: beamUniforms(),
      vertexShader: `
        attribute float seed; uniform vec3 uOrigin, uAxis; uniform float uCos, uPower, uTime, uScale; varying float vLight;
        void main() {
          vec3 p = position;
          float t = uTime * (.05 + seed * .06) + seed * 40.;
          p += vec3(sin(t * 1.7 + seed * 9.), sin(t * 1.1) + .3 * sin(t * 2.9), cos(t * 1.3 + seed * 5.)) * .16;
          vec3 d = p - uOrigin; float far = length(d);
          float inside = smoothstep(uCos, mix(uCos, 1., .75), dot(d / far, uAxis));
          vLight = inside * uPower * (.25 + .75 * seed) * smoothstep(.3, 1.2, far) / (1. + far * .25);
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uScale * (.006 + .010 * seed * seed) / -mv.z;
          if (vLight < .004) gl_PointSize = 0.;
        }`,
      fragmentShader: `
        uniform vec3 uColor; varying float vLight;
        void main() {
          float a = smoothstep(.5, .1, length(gl_PointCoord - .5));
          gl_FragColor = vec4(uColor * a * vLight * .8, 1.);
          #include <colorspace_fragment>
        }`,
    }));
    this.points.frustumCulled = false;
  }
  setAmount(share: number) { this.points.geometry.setDrawRange(0, Math.round(this.count * share)); this.points.visible = share > 0; }
}

/** The faint haze along the beam. */
export class Haze {
  readonly mesh: Mesh<ConeGeometry, ShaderMaterial>;
  constructor() {
    const g = new ConeGeometry(1, 1, 48, 1, true);
    g.translate(0, -0.5, 0); g.rotateX(-Math.PI / 2); // the tip at the origin, opening towards +z
    this.mesh = new Mesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: beamUniforms(),
      vertexShader: `
        varying float vAlong; varying vec3 vN, vV;
        void main() {
          vAlong = position.z; vN = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.); vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uPower; varying float vAlong; varying vec3 vN, vV;
        void main() {
          float rim = pow(abs(dot(normalize(vN), normalize(vV))), 3.2);
          float a = rim * smoothstep(.02, .25, vAlong) * pow(1. - vAlong, 1.6) * uPower * .026;
          gl_FragColor = vec4(uColor * a, 1.);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
  }
}

export function aimBeam(m: { uniforms: Record<string, { value: unknown }> }, light: SpotLight, axis: Vector3, power: number) {
  (m.uniforms.uOrigin!.value as Vector3).copy(light.position);
  (m.uniforms.uAxis!.value as Vector3).copy(axis);
  m.uniforms.uCos!.value = Math.cos(light.angle * 0.92);
  m.uniforms.uPower!.value = power;
}

/** A thin stream of motes that wanders from the beam towards something not found yet. */
export class HintStream {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  constructor() {
    const n = 46, r = random(5), seed = new Float32Array(n * 3);
    for (let i = 0; i < seed.length; i++) seed[i] = r();
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(seed, 3));
    this.points = new Points(g, new ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
      uniforms: { uFrom: { value: new Vector3() }, uTo: { value: new Vector3() }, uTime: { value: 0 }, uPower: { value: 0 }, uScale: { value: 1 }, uStill: { value: 0 }, uColor: { value: new Color('#ffdcae') } },
      vertexShader: `
        uniform vec3 uFrom, uTo; uniform float uTime, uPower, uScale, uStill; varying float vLight;
        void main() {
          float k = fract(position.x + uTime * (.16 + .08 * position.y));
          k = mix(k, 1., uStill);
          vec3 p = mix(uFrom, uTo, k * k * (3. - 2. * k));
          float spread = mix(.05 + .3 * sin(k * 3.14159), .3, uStill);
          p += (position.yzx - .5) * spread + vec3(0., sin(k * 6.283 + position.z * 6.) * .06, .25);
          vLight = uPower * mix(sin(k * 3.14159), .55, uStill);
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uScale * (.012 + .016 * position.z) / -mv.z;
        }`,
      fragmentShader: `
        uniform vec3 uColor; varying float vLight;
        void main() {
          float a = smoothstep(.5, 0., length(gl_PointCoord - .5));
          gl_FragColor = vec4(uColor * a * vLight * .7, 1.);
          #include <colorspace_fragment>
        }`,
    }));
    this.points.frustumCulled = false;
    this.points.visible = false;
  }
}
