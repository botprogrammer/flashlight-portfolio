import { CanvasTexture, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, type MeshStandardMaterialParameters } from 'three';

/** A repeatable random source, so the room is the same on every visit. */
export function random(seed: number) {
  return () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
}

export function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!] as const;
}

export function texture(c: HTMLCanvasElement, colour = true) {
  const t = new CanvasTexture(c);
  if (colour) t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Dithering hides the banding that long dark gradients would otherwise show. */
export const paint = (color: string | number, roughness = 0.8, more: MeshStandardMaterialParameters = {}) =>
  new MeshStandardMaterial({ color, roughness, dithering: true, ...more });

function woodTexture(base: [number, number, number], planks: number, seed: number) {
  const [c, g] = canvas(1024, 1024);
  const r = random(seed);
  const row = 1024 / planks;
  for (let p = 0; p < planks; p++) {
    let x = planks > 1 ? -r() * 500 : 0;
    while (x < 1024) {
      const len = planks > 1 ? 420 + r() * 300 : 1024;
      const tone = 0.86 + r() * 0.24;
      g.fillStyle = `rgb(${base.map((v) => v * tone).join()})`;
      g.fillRect(x, p * row, len, row);
      g.save(); g.beginPath(); g.rect(x, p * row, len, row); g.clip();
      for (let i = 0; i < 70 / Math.sqrt(planks); i++) {
        const y = p * row + r() * row, bend = (r() - 0.5) * row * 0.35;
        g.strokeStyle = `rgba(${r() < 0.7 ? '30,16,6' : '255,225,180'},${0.03 + r() * 0.09})`;
        g.lineWidth = 0.6 + r() * 2.2;
        g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + len * 0.3, y + bend, x + len * 0.6, y - bend, x + len, y + bend * 0.4); g.stroke();
      }
      g.restore();
      if (planks > 1) { g.fillStyle = 'rgba(12,7,3,.55)'; g.fillRect(x + len - 1.5, p * row, 2, row); }
      x += len;
    }
    if (planks > 1) { g.fillStyle = 'rgba(12,7,3,.6)'; g.fillRect(0, p * row, 1024, 2); }
  }
  return texture(c);
}

function plasterBump() {
  const [c, g] = canvas(512, 512);
  g.fillStyle = '#808080'; g.fillRect(0, 0, 512, 512);
  const r = random(7);
  for (let i = 0; i < 2600; i++) {
    const s = 3 + r() * 26, x = r() * 512, y = r() * 512, v = r() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${0.012 + r() * 0.025})`;
    // Draw across the edges too, so the tile has no seam.
    for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) {
      if (x + ox < -40 || x + ox > 552 || y + oy < -40 || y + oy > 552) continue;
      g.beginPath(); g.ellipse(x + ox, y + oy, s, s * 0.45, r() * 3, 0, 7); g.fill();
    }
  }
  const t = texture(c, false);
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

export function makeSurfaces() {
  const floor = woodTexture([150, 108, 72], 7, 11);
  floor.wrapS = floor.wrapT = RepeatWrapping;
  floor.repeat.set(1.6, 1.5);
  const bump = plasterBump();
  bump.repeat.set(5, 2.5);
  return {
    wallUpper: paint('#b4b3a6', 0.94, { bumpMap: bump, bumpScale: 1.6 }),
    wallLower: paint('#4b5a58', 0.88, { bumpMap: bump, bumpScale: 1.2 }),
    ceiling: paint('#bdb9ad', 0.96),
    trim: paint('#3f4c4a', 0.6),
    floor: paint('#ffffff', 0.62, { map: floor }),
    walnut: paint('#ffffff', 0.5, { map: woodTexture([116, 74, 46], 1, 23) }),
    oak: paint('#ffffff', 0.58, { map: woodTexture([188, 146, 98], 1, 5) }),
    black: paint('#1b1c1e', 0.45, { metalness: 0.25 }),
    brass: paint('#b98d4b', 0.32, { metalness: 0.85 }),
    green: paint('#2c4a40', 0.34, { metalness: 0.1 }),
    ivory: paint('#e6dcc6', 0.5),
    ebony: paint('#26211d', 0.36),
    linen: paint('#cfc4ae', 0.95),
    rust: paint('#a5502f', 0.8),
    ink: paint('#26364a', 0.8),
    ochre: paint('#c08a35', 0.8),
    paper: paint('#efe8d8', 0.9),
    clay: paint('#b56b48', 0.85),
    leaf: paint('#47663f', 0.6),
  };
}
export type Surfaces = ReturnType<typeof makeSurfaces>;
