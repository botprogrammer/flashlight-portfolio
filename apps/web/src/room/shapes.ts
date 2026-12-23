import {
  CylinderGeometry, ExtrudeGeometry, Group, LatheGeometry, Mesh, Shape, Vector2, type BufferGeometry, type Material, type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function solid(geometry: BufferGeometry, material: Material | Material[], x = 0, y = 0, z = 0) {
  const m = new Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
/** A box with slightly eased edges, so it catches the light like a made object. */
export const box = (w: number, h: number, d: number, mat: Material, x = 0, y = 0, z = 0, r = 0.006) =>
  solid(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), mat, x, y, z);
export const rod = (top: number, bottom: number, h: number, mat: Material, x = 0, y = 0, z = 0, seg = 32) =>
  solid(new CylinderGeometry(top, bottom, h, seg), mat, x, y, z);
/** Spins a profile given as [radius, height] pairs. */
export const turned = (points: [number, number][], mat: Material, x = 0, y = 0, z = 0, seg = 40) =>
  solid(new LatheGeometry(points.map(([r, h]) => new Vector2(r, h)), seg), mat, x, y, z);
export const group = (...children: Object3D[]) => { const g = new Group(); g.add(...children); return g; };

const base: [number, number][] = [[0, 0], [0.3, 0], [0.31, 0.03], [0.3, 0.09], [0.25, 0.13], [0.24, 0.17], [0.27, 0.2], [0.2, 0.25]];
const profiles = {
  pawn: [...base, [0.12, 0.34], [0.09, 0.55], [0.17, 0.6], [0.1, 0.63], [0.14, 0.68], [0.165, 0.76], [0.14, 0.85], [0.08, 0.9], [0, 0.92]],
  rook: [...base, [0.17, 0.32], [0.14, 0.68], [0.2, 0.74], [0.22, 0.78], [0.22, 0.96], [0.15, 0.96], [0.15, 0.88], [0, 0.88]],
  bishop: [...base, [0.13, 0.38], [0.09, 0.78], [0.19, 0.83], [0.11, 0.87], [0.16, 0.98], [0.15, 1.08], [0.06, 1.24], [0.045, 1.26], [0.055, 1.31], [0, 1.35]],
  queen: [...base, [0.15, 0.4], [0.1, 0.95], [0.21, 1.0], [0.12, 1.05], [0.15, 1.2], [0.23, 1.38], [0.18, 1.36], [0.12, 1.42], [0.05, 1.44], [0.06, 1.5], [0, 1.54]],
} satisfies Record<string, [number, number][]>;

/** Turned chess pieces, about `height` metres tall. */
export function piece(kind: keyof typeof profiles, height: number, mat: Material) {
  const p = profiles[kind];
  const s = height / p[p.length - 1]![1];
  return turned(p.map(([r, h]) => [r * s, h * s]), mat);
}

export function knight(height: number, mat: Material) {
  const s = new Shape();
  s.moveTo(-0.2, 0.22);
  s.bezierCurveTo(-0.24, 0.45, -0.3, 0.62, -0.25, 0.86); // back of the neck
  s.bezierCurveTo(-0.21, 1.06, -0.1, 1.17, 0.0, 1.2);
  s.lineTo(0.02, 1.32); // ear
  s.bezierCurveTo(0.08, 1.28, 0.11, 1.22, 0.12, 1.15);
  s.bezierCurveTo(0.2, 1.08, 0.25, 0.99, 0.31, 0.87); // forehead to nose
  s.bezierCurveTo(0.37, 0.8, 0.38, 0.73, 0.34, 0.68);
  s.bezierCurveTo(0.29, 0.64, 0.25, 0.67, 0.21, 0.71); // mouth
  s.bezierCurveTo(0.14, 0.74, 0.08, 0.74, 0.05, 0.7); // jaw
  s.bezierCurveTo(0.06, 0.56, 0.2, 0.46, 0.2, 0.22); // chest
  s.closePath();
  const geometry = new ExtrudeGeometry(s, { depth: 0.13, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.045, bevelSegments: 5, curveSegments: 16 });
  geometry.translate(0, 0, -0.065);
  const k = height / 1.36;
  const head = solid(geometry, mat);
  const eyes = [-0.13, 0.13].map((z) => rod(0.022, 0.022, 0.015, mat, 0.13, 0.98, z, 12));
  eyes.forEach((e) => { e.rotation.x = Math.PI / 2; });
  const g = group(head, turned(base, mat), ...eyes);
  g.scale.setScalar(k);
  return group(g);
}
