import { CircleGeometry, DoubleSide, ExtrudeGeometry, Group, MathUtils, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, PointLight, Shape, TorusGeometry, type Object3D } from 'three';
import type { ObjectId } from '@flashlight/shared';
import { person, secretNote } from '../content.ts';
import { abstractPrint, note, resumeSheet, roadPoster, tradeReplay } from './screens.ts';
import { box, group, knight, piece, rod, solid, turned } from './shapes.ts';
import { paint, type Surfaces } from './surfaces.ts';

export type HotId = ObjectId | 'secret';

/** Something in the room that can be brought to life. `wake` runs from 0, asleep, to 1. */
export interface Thing {
  group: Group;
  /** The part people aim at. Its outline on screen is the target. */
  hit: Object3D;
  update(wake: number, time: number): void;
}

const { smoothstep, lerp } = MathUtils;

function monitor(s: Surfaces): Thing {
  const replay = tradeReplay();
  const glass = new MeshPhysicalMaterial({ color: '#050607', roughness: 0.5, specularIntensity: 0.12, emissive: '#ffffff', emissiveMap: replay.map, emissiveIntensity: 0, dithering: true });
  const frame = box(1.06, 0.62, 0.035, s.black, 0, 0.47, 0, 0.012);
  const screen = new Mesh(new PlaneGeometry(1.02, 0.574), glass);
  screen.position.set(0, 0.472, 0.0185);
  const head = group(frame, screen);
  const glow = new PointLight('#cfe0e6', 0, 2.4, 2);
  glow.position.set(0, 0.42, 0.35);
  const g = group(head, box(0.05, 0.3, 0.03, s.black, 0, 0.17, -0.04), box(0.3, 0.014, 0.2, s.black, 0, 0.008, -0.02), glow);
  let drawn = -1;
  return {
    group: g, hit: frame,
    update(wake, time) {
      glass.emissiveIntensity = smoothstep(wake, 0.05, 0.5) * 0.95;
      glow.intensity = wake * 0.5;
      const f = Math.floor(time * 24);
      if (wake > 0.01 && f !== drawn) { drawn = f; replay.draw(time); }
    },
  };
}

function chess(s: Surfaces): Thing {
  const hero = knight(0.36, s.ivory);
  const plinth = box(0.72, 0.035, 0.2, s.walnut, 0, 0.0175, 0);
  hero.position.y = 0.035;
  const others = ([['rook', 0.23, -0.27, s.ebony], ['pawn', 0.18, -0.165, s.ivory], ['bishop', 0.28, 0.165, s.ebony], ['queen', 0.32, 0.28, s.ivory]] as const)
    .map(([kind, h, x, mat]) => { const p = piece(kind, h, mat); p.position.set(x, 0.035, 0); return p; });
  const g = group(plinth, hero, ...others);
  const hit = group(box(0.74, 0.4, 0.2, s.ivory, 0, 0.2, 0));
  hit.visible = false;
  g.add(hit);
  return {
    group: g, hit,
    update(wake, time) {
      hero.rotation.y = -0.5 + smoothstep(wake, 0, 1) * Math.PI * 2 + wake * Math.sin(time * 0.5) * 0.35;
      others.forEach((p, i) => {
        const up = smoothstep(wake, 0.15 + i * 0.12, 0.6 + i * 0.12);
        p.visible = up > 0.001;
        p.scale.set(0.6 + 0.4 * up, Math.max(up, 0.001), 0.6 + 0.4 * up);
        p.rotation.y = (1 - up) * 2;
      });
    },
  };
}

function poster(s: Surfaces): Thing {
  const art = roadPoster();
  const print = paint('#ffffff', 0.75, { map: art.map, emissive: '#ffffff', emissiveMap: art.map, emissiveIntensity: 0 });
  const w = 0.92, h = 1.29, b = 0.032;
  const sheet = new Mesh(new PlaneGeometry(w - 0.13, h - 0.13), print);
  sheet.position.z = 0.013; sheet.receiveShadow = true;
  const mat = new Mesh(new PlaneGeometry(w, h), s.paper);
  mat.position.z = 0.01; mat.receiveShadow = true;
  const frame = group(
    box(w + b, b, 0.05, s.oak, 0, h / 2, 0.02), box(w + b, b, 0.05, s.oak, 0, -h / 2, 0.02),
    box(b, h, 0.05, s.oak, -w / 2, 0, 0.02), box(b, h, 0.05, s.oak, w / 2, 0, 0.02),
  );
  let drawn = -1, ride = 0, last = 0;
  return {
    group: group(mat, sheet, frame), hit: frame,
    update(wake, time) {
      ride += Math.min(time - last, 0.1) * wake; // the road gathers speed, it does not jump
      last = time;
      print.emissiveIntensity = wake * 0.16;
      const f = Math.floor(ride * 24);
      if (wake > 0.01 && f !== drawn) { drawn = f; art.draw(ride); }
    },
  };
}

function drawer(s: Surfaces): Thing {
  const w = 0.56, h = 0.62, d = 0.5;
  const body = group(
    box(w, 0.024, d + 0.02, s.walnut, 0, h, 0), box(w, 0.024, d, s.walnut, 0, 0.1, 0),
    box(0.022, h - 0.1, d, s.walnut, -w / 2 + 0.011, h / 2 + 0.05, 0), box(0.022, h - 0.1, d, s.walnut, w / 2 - 0.011, h / 2 + 0.05, 0),
    box(w, h - 0.1, 0.015, s.walnut, 0, h / 2 + 0.05, -d / 2 + 0.01),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => rod(0.013, 0.009, 0.1, s.brass, x! * (w / 2 - 0.05), 0.05, z! * (d / 2 - 0.05), 16)),
  );
  const front = (hh: number) => group(box(w - 0.05, hh, 0.02, s.walnut), box(0.12, 0.012, 0.022, s.brass, 0, 0, 0.018));
  const lower = front(0.24); lower.position.set(0, 0.24, d / 2);
  const face = front(0.19); face.position.set(0, 0, d / 2);
  const iw = w - 0.08;
  const paperMat = paint('#ffffff', 0.85, { map: resumeSheet(person.name, person.role), side: DoubleSide, emissive: '#fff3dc', emissiveIntensity: 0 });
  const page = solid(new PlaneGeometry(0.3, 0.424), paperMat);
  const tray = group(
    face, box(iw, 0.01, d - 0.03, s.oak, 0, -0.08, 0),
    box(0.012, 0.13, d - 0.03, s.oak, -iw / 2, -0.02, 0), box(0.012, 0.13, d - 0.03, s.oak, iw / 2, -0.02, 0),
    box(0.34, 0.02, 0.3, s.ink, -0.02, -0.06, 0.05), page,
  );
  tray.position.y = 0.49;
  return {
    group: group(body, lower, tray), hit: group(box(w, 0.3, 0.2, s.oak, 0, 0.52, d / 2 + 0.12)),
    update(wake, time) {
      const open = smoothstep(wake, 0, 0.5), lift = smoothstep(wake, 0.35, 1);
      tray.position.z = lerp(0.15, 0.3, open);
      // Lying in the drawer, then standing up out of it and turning to face the visitor.
      page.position.set(0, lerp(-0.045, 0.33 + Math.sin(time * 1.1) * 0.006 * wake, lift), lerp(0.05, 0.13, lift));
      page.rotation.set(lerp(-Math.PI / 2, -0.1, smoothstep(lift, 0, 0.8)), Math.sin(lift * Math.PI) * 0.25, lerp(0.06, -0.03, lift));
      paperMat.emissiveIntensity = wake * 0.1;
    },
  };
}

/** A canvas leaning on the wall, with a note tucked behind it. */
function secret(s: Surfaces): Thing {
  const print = solid(new PlaneGeometry(0.54, 0.72), paint('#fff', 0.9, { map: abstractPrint() }), 0, 0.37, 0.0161);
  const lean = group(box(0.58, 0.76, 0.03, s.ebony, 0, 0.38, 0), print);
  lean.rotation.x = -0.2; lean.position.z = 0.2;
  const paper = solid(new PlaneGeometry(0.28, 0.21), paint('#ffffff', 0.9, { map: note(secretNote), side: DoubleSide, emissive: '#f3dfa2', emissiveIntensity: 0 }));
  const hit = group(box(0.2, 0.2, 0.01, s.paper, -0.33, 0.68, 0.1));
  hit.visible = false;
  return {
    group: group(lean, paper, hit), hit,
    update(wake) {
      const out = smoothstep(wake, 0, 1);
      paper.position.set(lerp(-0.2, -0.36, out), lerp(0.72, 0.86, out), lerp(0.035, 0.09, out));
      paper.rotation.set(-0.15, 0, lerp(0.42, 0.07, out));
      (paper.material as MeshStandardMaterial).emissiveIntensity = wake * 0.12;
    },
  };
}

export function makeThings(s: Surfaces): Record<HotId, Thing> {
  const things = { monitor: monitor(s), chess: chess(s), poster: poster(s), drawer: drawer(s), secret: secret(s) };
  things.drawer.hit.visible = false;
  things.drawer.group.add(things.drawer.hit);
  return things;
}

function desk(s: Surfaces) {
  const leg = (x: number, z: number, tx: number, tz: number) => { const l = rod(0.021, 0.013, 0.72, s.walnut, x, 0.36, z, 20); l.rotation.set(tz, 0, tx); return l; };
  return group(
    box(2.1, 0.036, 0.78, s.walnut, 0, 0.732, 0, 0.012), box(1.86, 0.06, 0.5, s.walnut, 0, 0.69, 0),
    leg(-0.94, 0.3, -0.07, -0.05), leg(0.94, 0.3, 0.07, -0.05), leg(-0.94, -0.3, -0.07, 0.05), leg(0.94, -0.3, 0.07, 0.05),
  );
}

function deskLamp(s: Surfaces) {
  const arm = (len: number, x: number, y: number, a: number) => { const r = rod(0.008, 0.008, len, s.brass, x, y, 0, 12); r.rotation.z = a; return r; };
  const shade = turned([[0.022, 0.12], [0.03, 0.115], [0.045, 0.08], [0.085, 0], [0.08, 0], [0.04, 0.076], [0.024, 0.108]], s.green);
  shade.material = s.green.clone(); (shade.material as MeshStandardMaterial).side = DoubleSide;
  shade.position.set(0.235, 0.475, 0); shade.rotation.z = 0.42;
  return group(rod(0.085, 0.09, 0.018, s.green, 0, 0.009, 0), arm(0.34, -0.05, 0.18, 0.3), arm(0.36, 0.06, 0.45, -1.05), rod(0.014, 0.014, 0.03, s.brass, -0.1, 0.345, 0, 12), shade);
}

function books(s: Surfaces, spec: [keyof Surfaces, number, number][], upright = true) {
  const g = new Group();
  let at = 0;
  for (const [mat, thick, tall] of spec) {
    g.add(upright ? box(thick, tall, 0.15, s[mat], at + thick / 2, tall / 2, 0, 0.004) : box(tall, thick, 0.17, s[mat], 0, at + thick / 2, 0, 0.004));
    at += thick + 0.0015;
  }
  return g;
}

function plant(s: Surfaces) {
  const blade = new Shape();
  blade.moveTo(-0.022, 0); blade.bezierCurveTo(-0.055, 0.3, -0.045, 0.6, 0, 0.86); blade.bezierCurveTo(0.045, 0.6, 0.055, 0.3, 0.022, 0);
  const geometry = new ExtrudeGeometry(blade, { depth: 0.006, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1, curveSegments: 10 });
  const pot = turned([[0, 0], [0.12, 0], [0.155, 0.26], [0.165, 0.28], [0.15, 0.285], [0.14, 0.25], [0, 0.25]], s.clay);
  const g = group(pot);
  for (let i = 0; i < 11; i++) {
    const b = solid(geometry, s.leaf);
    const a = i * 2.4, r = 0.025 + (i % 4) * 0.02;
    b.position.set(Math.cos(a) * r, 0.24, Math.sin(a) * r);
    b.rotation.set(Math.sin(a) * 0.2, a, -Math.cos(a) * 0.12);
    b.scale.setScalar(0.7 + ((i * 7) % 5) * 0.1);
    g.add(b);
  }
  return g;
}

function stool(s: Surfaces) {
  const g = group(turned([[0, 0.45], [0.16, 0.45], [0.178, 0.462], [0.178, 0.474], [0.165, 0.484], [0, 0.478]], s.oak));
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.5, l = rod(0.014, 0.011, 0.47, s.oak, Math.cos(a) * 0.14, 0.228, Math.sin(a) * 0.14, 14);
    l.rotation.set(-Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2);
    g.add(l);
  }
  const ring = solid(new TorusGeometry(0.145, 0.006, 8, 40), s.brass, 0, 0.17, 0); ring.rotation.x = Math.PI / 2;
  g.add(ring);
  return g;
}

/** Everything that is there to cast good shadows and make the room feel lived in. */
export function makeFurniture(s: Surfaces) {
  const mug = turned([[0, 0], [0.036, 0], [0.04, 0.01], [0.04, 0.095], [0.035, 0.095], [0.035, 0.012], [0, 0.012]], s.clay);
  const pencils = group(mug, ...[[0.008, 0.1, 0.2], [-0.014, -0.16, 0.1], [0.012, -0.05, -0.22]].map(([x, rz, rx], i) => {
    const p = rod(0.0035, 0.0035, 0.17, [s.ochre, s.rust, s.ink][i]!, x!, 0.1, 0, 6); p.rotation.set(rx!, 0, rz!); return p;
  }));
  const keyboard = group(box(0.42, 0.014, 0.13, s.linen, 0, 0.012, 0), ...Array.from({ length: 4 }, (_, i) => box(0.39, 0.007, 0.022, s.paper, 0, 0.0215, -0.044 + i * 0.029, 0.003)));
  const mouse = turned([[0, 0.028], [0.018, 0.026], [0.03, 0.014], [0.032, 0]], s.linen); mouse.scale.z = 1.6;
  const vase = turned([[0, 0], [0.045, 0], [0.07, 0.06], [0.072, 0.1], [0.04, 0.17], [0.026, 0.2], [0.032, 0.225], [0.024, 0.222], [0.018, 0.2], [0, 0.19]], s.green);

  const shelf = group(
    box(1.24, 0.028, 0.24, s.oak, 0, 0, 0.12), box(1.24, 0.028, 0.24, s.oak, 0, -0.42, 0.12),
    ...[-0.52, 0.52].map((x) => box(0.012, 0.5, 0.012, s.brass, x, -0.2, 0.012)),
  );
  const row = books(s, [['ink', 0.034, 0.24], ['linen', 0.026, 0.22], ['rust', 0.042, 0.25], ['paper', 0.022, 0.2], ['green', 0.036, 0.235], ['ochre', 0.024, 0.21], ['ebony', 0.04, 0.26], ['linen', 0.03, 0.23]]);
  row.position.set(-0.54, -0.406, 0.12);
  const tilted = box(0.03, 0.23, 0.15, s.ink, -0.235, -0.3, 0.12, 0.004); tilted.rotation.z = 0.24;
  const pile = books(s, [['linen', 0.03, 0.24], ['green', 0.024, 0.21], ['rust', 0.03, 0.19]], false); pile.position.set(0.33, -0.406, 0.12);
  const bowl = turned([[0, 0], [0.03, 0], [0.075, 0.045], [0.08, 0.06], [0.074, 0.058], [0.03, 0.01], [0, 0.01]], s.ivory, 0.33, -0.321, 0.12);
  vase.position.set(0.06, -0.406, 0.12);
  shelf.add(row, tilted, pile, bowl, vase);

  const table = desk(s);
  const lamp = deskLamp(s); lamp.position.set(-0.95, 0.75, -0.14);
  const deskBooks = books(s, [['ink', 0.034, 0.26], ['ochre', 0.024, 0.23], ['paper', 0.02, 0.21]], false); deskBooks.position.set(0.72, 0.75, -0.08); deskBooks.rotation.y = 0.25;
  pencils.position.set(0.5, 0.75, 0.02); keyboard.position.set(-0.02, 0.75, 0.2); mouse.position.set(0.34, 0.75, 0.21);
  table.add(lamp, deskBooks, pencils, keyboard, mouse);

  const rug = solid(new CircleGeometry(1.25, 72), paint('#9b8f78', 1), 0, 0.006, 0); rug.rotation.x = -Math.PI / 2; rug.castShadow = false;
  const band = solid(new CircleGeometry(1.08, 72), paint('#c2b69c', 1), 0, 0.009, 0); band.rotation.x = -Math.PI / 2; band.castShadow = false;

  const enamel = s.green.clone(); enamel.side = DoubleSide;
  const inner = paint('#fff1d6', 0.6, { side: DoubleSide, emissive: '#ffd9a0', emissiveIntensity: 0 });
  const bulb = paint('#fff4e0', 0.4, { emissive: '#ffe2b0', emissiveIntensity: 0 });
  const pendant = group(
    turned([[0.02, 0.21], [0.034, 0.205], [0.04, 0.165], [0.06, 0.148], [0.105, 0.128], [0.155, 0.098], [0.198, 0.062], [0.23, 0.024], [0.244, 0]], enamel),
    turned([[0.02, 0.17], [0.058, 0.142], [0.103, 0.122], [0.152, 0.092], [0.194, 0.057], [0.226, 0.021], [0.24, 0.001]], inner),
    turned([[0, -0.012], [0.03, 0], [0.042, 0.03], [0.03, 0.07], [0.015, 0.1], [0, 0.1]], bulb),
    rod(0.0045, 0.0045, 1.6, s.black, 0, 1, 0, 8),
  );
  pendant.traverse((o) => { o.castShadow = false; });
  const setPendant = (v: number) => { inner.emissiveIntensity = v * 0.9; bulb.emissiveIntensity = v * 4; };

  return { desk: table, shelf, plant: plant(s), stool: stool(s), rug: group(rug, band), pendant, setPendant };
}
