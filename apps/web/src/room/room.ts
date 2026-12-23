import {
  ACESFilmicToneMapping, Box3, Color, DirectionalLight, Group, HemisphereLight, MathUtils, Mesh, PCFShadowMap, PerspectiveCamera, PlaneGeometry,
  PointLight, Ray, Scene, SpotLight, Vector2, Vector3, WebGLRenderer, type Object3D,
} from 'three';
import { approach } from '@flashlight/shared';
import { Dust, Haze, HintStream, aimBeam, lensPattern } from './effects.ts';
import { makeFurniture, makeThings, type HotId } from './objects.ts';
import { LEVELS, Quality } from './quality.ts';
import { box } from './shapes.ts';
import { makeSurfaces } from './surfaces.ts';

export interface Rect { x: number; y: number; w: number; h: number }
export type Rects = Record<HotId, Rect>;

const HEIGHT = 3.15;
const HOT: HotId[] = ['monitor', 'chess', 'poster', 'drawer', 'secret'];
const { lerp } = MathUtils;

type Place = [x: number, y: number, z: number, scale?: number, turn?: number];
interface Arrangement {
  view: [width: number, height: number]; eye: number; look: number; half: number; beam: number;
  places: Record<HotId | 'desk' | 'shelf' | 'plant' | 'stool' | 'rug' | 'pendant', Place>;
}
/** The same furniture, set out for a wide screen and for a phone held upright. */
const WIDE: Arrangement = {
  view: [5.5, 3.15], eye: 1.5, look: 1.42, half: 3.1, beam: 1.0,
  places: {
    desk: [-0.2, 0, 0.5], monitor: [-0.1, 0.75, 0.42], poster: [-2.02, 1.72, 0], shelf: [1.72, 1.72, 0], chess: [1.8, 1.734, 0.12],
    drawer: [1.42, 0, 0.42], secret: [2.3, 0, 0.02], plant: [-1.72, 0, 0.75, 1.05],
    stool: [-0.75, 0, 1.75, 1, 0.3], rug: [-0.3, 0, 1.75], pendant: [0.62, 2.28, 0.95],
  },
};
const TALL: Arrangement = {
  view: [2.3, 4.2], eye: 1.55, look: 1.36, half: 1.5, beam: 0.62,
  places: {
    desk: [-0.27, 0, 0.5, 0.74], monitor: [-0.34, 0.555, 0.45, 0.8], poster: [-0.55, 1.98, 0, 0.86], shelf: [0.56, 1.8, 0, 0.72], chess: [0.58, 1.811, 0.086, 0.86],
    drawer: [0.76, 0, 0.5, 0.82], secret: [-0.2, 0, 0.02, 0.72], plant: [-1.0, 0, 1.2, 0.72],
    stool: [-0.3, 0, 2.1, 0.9, 0.3], rug: [0, 0, 1.9, 0.86], pendant: [0.05, 2.62, 0.9, 0.8],
  },
};

const DARK = { hemi: 0.17, moon: 0.28 };
const LIT = { hemi: 1.35, moon: 0.3 };

export class Room {
  readonly rects = {} as Rects;
  onLayout: () => void = () => undefined;
  readonly quality: Quality;
  /** Where the beam meets the room, for tests and tuning. */
  readonly spot = new Vector3(0, 1, 0);

  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(30, 1, 0.1, 30);
  private readonly surfaces = makeSurfaces();
  private readonly things = makeThings(this.surfaces);
  private readonly furniture = makeFurniture(this.surfaces);
  private readonly shell = new Group();
  private readonly torch = new SpotLight('#ffdcae', 0, 14, 0.2, 0.8, 1.6);
  private readonly bounce = new PointLight('#ffcf9a', 0, 3.4, 2);
  private readonly ceilingSpot = new SpotLight('#ffdfb4', 0, 9, 1.18, 0.9, 1.5);
  private readonly ceilingFill = new PointLight('#ffe2bd', 0, 9, 1.3);
  private readonly hemi = new HemisphereLight('#6f88aa', '#1c1a18', DARK.hemi);
  private readonly moon = new DirectionalLight('#86a3cc', DARK.moon);
  private readonly dust = new Dust();
  private readonly haze = new Haze();
  private readonly hint = new HintStream();
  private readonly wake: Record<HotId, number> = { monitor: 0, chess: 0, poster: 0, drawer: 0, secret: 0 };
  private readonly awake = new Set<HotId>();
  private readonly solids: Box3[] = [];
  private readonly ray = new Ray();
  private readonly axis = new Vector3();
  private arrangement = WIDE;
  private torchOn = false;
  private torchLevel = 0;
  private torchDim = 1;
  private ceiling = 0;
  private hintTo: HotId | null = null;
  private hintLevel = 0;
  private reach = 6;
  private time = 0;
  private readonly reduced: boolean;
  private readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, reducedMotion: boolean) {
    this.canvas = canvas;
    this.reduced = reducedMotion;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene.background = new Color('#05070a');
    this.quality = new Quality(devicePixelRatio);
    this.build();
    this.applyQuality();
    this.resize();
  }

  private build() {
    const { scene, torch, furniture: f, things, ceilingSpot } = this;
    torch.map = lensPattern();
    torch.castShadow = true;
    torch.shadow.radius = 2.6;
    torch.shadow.bias = -0.0006; torch.shadow.normalBias = 0.012;
    torch.shadow.camera.near = 0.4; torch.shadow.camera.far = 10;
    ceilingSpot.shadow.mapSize.set(1024, 1024);
    ceilingSpot.shadow.radius = 5; ceilingSpot.shadow.bias = -0.0008; ceilingSpot.shadow.normalBias = 0.02;
    ceilingSpot.shadow.camera.near = 0.2; ceilingSpot.shadow.camera.far = 8;
    this.moon.position.set(-3, 4, 5);
    scene.add(this.shell, torch, torch.target, this.bounce, ceilingSpot, ceilingSpot.target, this.ceilingFill, this.hemi, this.moon,
      this.haze.mesh, this.dust.points, this.hint.points, f.desk, f.shelf, f.plant, f.stool, f.rug, f.pendant, ...HOT.map((id) => things[id].group));
    if (this.reduced) this.dust.points.visible = false;
  }

  /** Walls, floor and ceiling, sized to the arrangement. */
  private buildShell() {
    const { shell, surfaces: s, arrangement: { half } } = this;
    shell.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); });
    shell.clear();
    const plane = (w: number, h: number, mat: Mesh['material'], place: (m: Object3D) => void) => {
      const m = new Mesh(new PlaneGeometry(w, h), mat);
      m.receiveShadow = true; place(m); shell.add(m);
    };
    const depth = 8, split = 0.98;
    for (const [mat, y0, y1] of [[s.wallLower, 0, split], [s.wallUpper, split, HEIGHT]] as const) {
      const h = y1 - y0, y = (y0 + y1) / 2;
      plane(half * 2, h, mat, (m) => m.position.set(0, y, 0));
      for (const side of [-1, 1]) plane(depth, h, mat, (m) => { m.position.set(side * half, y, depth / 2); m.rotation.y = -side * Math.PI / 2; });
    }
    plane(half * 2, depth, s.floor, (m) => { m.position.set(0, 0, depth / 2); m.rotation.x = -Math.PI / 2; });
    plane(half * 2, depth, s.ceiling, (m) => { m.position.set(0, HEIGHT, depth / 2); m.rotation.x = Math.PI / 2; });
    shell.add(box(half * 2, 0.11, 0.018, s.trim, 0, 0.055, 0.009), box(half * 2, 0.022, 0.022, s.trim, 0, split, 0.011));
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    const aspect = w / h, next = aspect < 0.82 ? TALL : WIDE;
    if (next !== this.arrangement || !this.shell.children.length) { this.arrangement = next; this.arrange(); }
    const { view, eye, look } = this.arrangement, away = 6.2;
    this.camera.aspect = aspect;
    this.camera.fov = 2 * MathUtils.RAD2DEG * Math.atan(Math.max(view[1], view[0] / aspect) / 2 / away);
    this.camera.position.set(0, eye, away);
    this.camera.lookAt(0, look, 0);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    const scale = (h * this.renderer.getPixelRatio()) / (2 * Math.tan((this.camera.fov * MathUtils.DEG2RAD) / 2));
    for (const m of [this.dust.points.material, this.hint.points.material]) m.uniforms.uScale!.value = scale;
    this.measure(w, h);
    this.onLayout();
  }

  private arrange() {
    const { places } = this.arrangement;
    const objects: Record<keyof Arrangement['places'], Object3D> = {
      ...this.furniture, monitor: this.things.monitor.group, chess: this.things.chess.group, poster: this.things.poster.group,
      drawer: this.things.drawer.group, secret: this.things.secret.group,
    };
    for (const [name, [x, y, z, scale = 1, turn = 0]] of Object.entries(places) as [keyof typeof places, Place][]) {
      objects[name].position.set(x, y, z);
      objects[name].scale.setScalar(scale);
      objects[name].rotation.y = turn;
    }
    this.buildShell();
    for (const id of HOT) this.things[id].update(this.wake[id], this.time);
    const [px, py, pz] = places.pendant;
    this.ceilingSpot.position.set(px, py + 0.1, pz);
    this.ceilingSpot.target.position.set(px * 0.6, 0, pz + 0.1);
    this.ceilingFill.position.set(px * 0.3, 2.0, 2.6);
    this.scene.updateMatrixWorld(true);
    this.solids.length = 0;
    for (const o of [this.things.monitor.hit, this.things.drawer.hit, this.furniture.desk.children[0]!, this.things.chess.hit]) this.solids.push(new Box3().setFromObject(o));
  }

  /** Where each object sits on screen, in CSS pixels. */
  private measure(w: number, h: number) {
    const b = new Box3(), v = new Vector3();
    for (const id of HOT) {
      b.setFromObject(this.things[id].hit);
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
      for (let i = 0; i < 8; i++) {
        v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(this.camera);
        const x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      this.rects[id] = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
  }

  private applyQuality() {
    const l = LEVELS[this.quality.level]!;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, l.pixelRatio));
    this.dust.setAmount(this.reduced ? 0 : l.dust);
    const { shadow } = this.torch;
    if (shadow.mapSize.x !== l.shadow) { shadow.mapSize.set(l.shadow, l.shadow); shadow.map?.dispose(); shadow.map = null; }
  }

  /** Compiles every shader both lighting set-ups need, so nothing stutters later. */
  async warmUp() {
    this.useCeilingShadows(true);
    await this.renderer.compileAsync(this.scene, this.camera);
    this.useCeilingShadows(false);
    await this.renderer.compileAsync(this.scene, this.camera);
  }

  /** One shadow-casting light at a time: the torch while exploring, the ceiling light at the end. */
  private useCeilingShadows(on: boolean) {
    this.torch.castShadow = !on;
    this.ceilingSpot.castShadow = on;
  }

  setTorch(on: boolean) { this.torchOn = on; }
  /** The click: out for an instant, then full. */
  strike() { this.torchOn = true; this.torchLevel = 0; }
  setAwake(id: HotId, on: boolean) { if (on) this.awake.add(id); else this.awake.delete(id); }
  setCeiling(level: number, torch: number) {
    const on = level > 0;
    if (on !== this.ceilingSpot.castShadow && (on || torch > 0)) this.useCeilingShadows(on);
    this.ceiling = level;
    this.torchDim = torch;
  }
  setHint(id: HotId | null) { this.hintTo = id; }

  /** @param aim screen space, x right and y up, -1 to 1 */
  render(aim: { x: number; y: number }, dt: number) {
    const { torch, camera, arrangement: { half, beam }, time } = this;
    this.time += dt;

    // Follow the aim to whatever it lands on, easing the depth so edges do not make the light hop.
    this.ray.origin.copy(camera.position);
    this.ray.direction.set(aim.x, aim.y, 0.5).unproject(camera).sub(camera.position).normalize();
    const { origin: o, direction: d } = this.ray;
    let t = o.z / -d.z;
    if (d.y < 0) t = Math.min(t, -o.y / d.y); else if (d.y > 0) t = Math.min(t, (HEIGHT - o.y) / d.y);
    if (d.x) t = Math.min(t, (Math.sign(d.x) * half - o.x) / d.x);
    const hit = new Vector3();
    for (const b of this.solids) if (this.ray.intersectBox(b, hit)) t = Math.min(t, hit.distanceTo(o));
    this.reach += (t - this.reach) * approach(9, dt);
    this.spot.copy(o).addScaledVector(d, this.reach);

    // The hand is low and to one side of the eye, and drifts as it turns. That is what makes shadows slide.
    const side = half / WIDE.half;
    torch.position.set((1.25 - aim.x * 1.75) * side, o.y - 0.5 + aim.y * 0.35, o.z - 2.5);
    torch.target.position.copy(this.spot);
    this.axis.copy(this.spot).sub(torch.position);
    const distance = this.axis.length();
    this.axis.divideScalar(distance);
    torch.angle = Math.atan(beam / distance);

    const goal = this.torchOn ? 1 : 0;
    this.torchLevel += (goal - this.torchLevel) * approach(this.reduced ? 6 : goal ? 38 : 14, dt);
    const power = this.torchLevel * this.torchDim;
    torch.intensity = power * 46;
    this.bounce.position.copy(this.spot).addScaledVector(d, -0.55);
    this.bounce.intensity = power * 0.5;

    const c = this.ceiling;
    this.hemi.intensity = lerp(DARK.hemi, LIT.hemi, c);
    this.hemi.color.set('#6f88aa').lerp(new Color('#fff0dc'), c);
    this.hemi.groundColor.set('#1c1a18').lerp(new Color('#8a7058'), c);
    this.moon.intensity = lerp(DARK.moon, LIT.moon, c);
    this.ceilingSpot.intensity = c * 24;
    this.ceilingFill.intensity = c * 9;
    this.furniture.setPendant(c);

    for (const id of HOT) {
      const goalWake = this.awake.has(id) ? 1 : 0, w = this.wake[id];
      if (w !== goalWake) this.wake[id] = goalWake ? Math.min(1, w + dt / 1.5) : Math.max(0, w - dt / 0.8);
      if (w > 0 || goalWake) this.things[id].update(this.wake[id], time);
    }

    aimBeam(this.dust.points.material, torch, this.axis, power);
    this.dust.points.material.uniforms.uTime!.value = time;
    aimBeam(this.haze.mesh.material, torch, this.axis, power);
    this.haze.mesh.position.copy(torch.position);
    this.haze.mesh.lookAt(this.spot);
    this.haze.mesh.scale.set(beam * 0.8, beam * 0.8, distance * 0.96);

    this.hintLevel += ((this.hintTo ? 1 : 0) - this.hintLevel) * approach(1.6, dt);
    const h = this.hint.points;
    h.visible = this.hintLevel > 0.01;
    if (h.visible) {
      const u = h.material.uniforms;
      if (this.hintTo) new Box3().setFromObject(this.things[this.hintTo].hit).getCenter(u.uTo!.value as Vector3);
      (u.uFrom!.value as Vector3).copy(this.spot);
      u.uTime!.value = time; u.uPower!.value = this.hintLevel; u.uStill!.value = this.reduced ? 1 : 0;
    }
    this.renderer.render(this.scene, camera);
  }

  /** Report how long the last frame took. Quality steps down while that helps. */
  frameTook(ms: number) { if (this.quality.frame(ms)) { this.applyQuality(); this.resize(); } }

  get stats() {
    const { calls, triangles } = this.renderer.info.render, size = this.renderer.getDrawingBufferSize(new Vector2());
    return { calls, triangles, width: size.x, height: size.y, level: this.quality.level, shadows: this.torch.castShadow || this.ceilingSpot.castShadow };
  }
}
