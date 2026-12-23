import { canvas, random, texture } from './surfaces.ts';

/** Candles for the replay: a calm climb, one impatient mistake, then a slow recovery. */
const candles = (() => {
  const r = random(42);
  let price = 40;
  return Array.from({ length: 34 }, (_, i) => {
    const drift = i < 14 ? 1.5 : i < 20 ? -4.2 : 1.7;
    const open = price, close = price + drift + (r() - 0.5) * 5;
    price = close;
    return { open, close, high: Math.max(open, close) + r() * 2.5, low: Math.min(open, close) - r() * 2.5 };
  });
})();

/** The replay on the monitor: candles arrive one by one behind a moving playhead. */
export function tradeReplay() {
  const [c, g] = canvas(960, 540);
  const map = texture(c);
  const lo = Math.min(...candles.map((k) => k.low)) - 4, hi = Math.max(...candles.map((k) => k.high)) + 6;
  const X = (i: number) => 60 + i * 24.6, Y = (p: number) => 430 - ((p - lo) / (hi - lo)) * 350;
  const draw = (t: number) => {
    const at = (t * 5.5) % (candles.length + 10);
    const shown = Math.min(at, candles.length);
    g.fillStyle = '#101418'; g.fillRect(0, 0, 960, 540);
    g.strokeStyle = '#222a31'; g.lineWidth = 2;
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(40, 80 + i * 88); g.lineTo(920, 80 + i * 88); g.stroke(); }
    candles.forEach((k, i) => {
      if (i >= shown) return;
      const part = Math.min(1, shown - i), up = k.close >= k.open;
      const close = k.open + (k.close - k.open) * part;
      const lost = i >= 14 && i < 20;
      g.fillStyle = g.strokeStyle = up ? '#8fb8a0' : lost ? '#e07a55' : '#b98a78';
      g.lineWidth = 3;
      g.beginPath(); g.moveTo(X(i), Y(k.high)); g.lineTo(X(i), Y(k.low)); g.stroke();
      const y0 = Y(Math.max(k.open, close)), y1 = Y(Math.min(k.open, close));
      g.fillRect(X(i) - 8, y0, 16, Math.max(3, y1 - y0));
    });
    if (shown > 15) { // the habit, bracketed
      const a = Math.min(1, (shown - 15) / 3);
      g.globalAlpha = a; g.strokeStyle = '#e9c9a0'; g.lineWidth = 3;
      g.strokeRect(X(14) - 16, Y(candles[13]!.high) - 14, X(19) - X(14) + 32, Y(candles[19]!.low) - Y(candles[13]!.high) + 28);
      g.globalAlpha = 1;
    }
    // transport bar
    const p = Math.min(1, at / candles.length);
    g.fillStyle = '#2b343c'; g.fillRect(110, 488, 800, 6);
    g.fillStyle = '#e9dcc4'; g.fillRect(110, 488, 800 * p, 6);
    g.beginPath(); g.arc(110 + 800 * p, 491, 11, 0, 7); g.fill();
    g.beginPath(); g.moveTo(52, 474); g.lineTo(82, 491); g.lineTo(52, 508); g.fill();
    map.needsUpdate = true;
  };
  draw(0);
  return { map, draw };
}

/** An original travel poster. The road is drawn line by line so it can move. */
export function roadPoster() {
  const W = 480, H = 672, horizon = 330;
  const [c, g] = canvas(W, H);
  const map = texture(c);
  const [still, s] = canvas(W, H);
  const sky = s.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#d9835a'); sky.addColorStop(0.55, '#ecb57c'); sky.addColorStop(1, '#f6dfae');
  s.fillStyle = sky; s.fillRect(0, 0, W, H);
  s.fillStyle = '#fbeecb'; s.beginPath(); s.arc(318, 218, 62, 0, 7); s.fill();
  const ridge = (points: number[], colour: string) => {
    s.fillStyle = colour; s.beginPath(); s.moveTo(0, H);
    points.forEach((y, i) => { const x = (i * W) / (points.length - 1); if (i) s.lineTo(x, y); else s.lineTo(0, y); });
    s.lineTo(W, H); s.fill();
  };
  ridge([292, 236, 268, 206, 262, 284, 246, 290, 270], '#b77a6b');
  ridge([300, 284, 252, 296, 312, 290, 300, 262, 286], '#7f6769');
  ridge([318, 306, 316, 322, 326, 318, 308, 316, 302], '#4c5a5c');

  const draw = (t: number) => {
    g.drawImage(still, 0, 0);
    const travel = t * 7;
    for (let y = horizon; y < H; y += 2) {
      const k = (y - horizon + 1) / (H - horizon), depth = 1 / k;
      const bend = Math.sin(depth * 0.32 + travel * 0.05) * 34 * (1 - k) ** 2;
      const mid = W / 2 + bend, half = 8 + k * 168;
      const band = Math.floor(depth * 2.2 + travel * 0.55) % 2 === 0;
      g.fillStyle = band ? '#5f7358' : '#586b52'; g.fillRect(0, y, W, 2);
      g.fillStyle = '#e8d3a4'; g.fillRect(mid - half - 2 - k * 7, y, half * 2 + 4 + k * 14, 2);
      g.fillStyle = '#39404a'; g.fillRect(mid - half, y, half * 2, 2);
      if ((((depth * 2.6 + travel * 0.75) % 2) + 2) % 2 < 1) { g.fillStyle = '#f1e3bf'; g.fillRect(mid - 1 - k * 6, y, 2 + k * 12, 2); }
    }
    // roadside poles sliding past
    for (let i = 0; i < 6; i++) {
      const z = 1.1 + (((i * 1.6 - travel * 0.32) % 9.6) + 9.6) % 9.6, k = 1 / z;
      const y = horizon + k * (H - horizon), h = 190 * k;
      for (const side of [-1, 1]) { g.fillStyle = '#2d3338'; g.fillRect(W / 2 + side * (20 + k * 218) - 2.5 * k, y - h, 1 + 5 * k, h); }
    }
    // one rider, seen from behind
    const lean = Math.sin(t * 1.3) * 0.06;
    g.save(); g.translate(W / 2 + 52 + Math.sin(t * 0.9) * 8, 548); g.rotate(lean); g.fillStyle = '#1f262c';
    g.beginPath(); g.ellipse(0, -8, 9, 27, 0, 0, 7); g.fill(); // wheel
    g.beginPath(); g.ellipse(0, -36, 19, 14, 0, 0, 7); g.fill(); // tail
    g.beginPath(); g.moveTo(-24, -40); g.quadraticCurveTo(-28, -88, 0, -92); g.quadraticCurveTo(28, -88, 24, -40); g.fill(); // jacket
    g.fillRect(-34, -62, 68, 6);
    g.fillStyle = '#d9835a'; g.beginPath(); g.arc(0, -103, 14, 0, 7); g.fill(); // helmet
    g.fillStyle = '#c4492e'; g.fillRect(-6, -40, 12, 5);
    g.restore();
    g.fillStyle = '#f3e6c8'; g.font = '600 41px "Palatino Linotype", Palatino, Georgia, serif'; g.textAlign = 'center';
    g.fillText('Take the long way', W / 2, 74);
    map.needsUpdate = true;
  };
  draw(0);
  return { map, draw };
}

/** The resume page in the drawer: shapes of text, not readable claims. */
export function resumeSheet(name: string, role: string) {
  const [c, g] = canvas(420, 594);
  g.fillStyle = '#f2ecdf'; g.fillRect(0, 0, 420, 594);
  g.fillStyle = '#23211d'; g.font = '600 34px "Palatino Linotype", Palatino, Georgia, serif'; g.fillText(name, 40, 76);
  g.font = '19px system-ui, sans-serif'; g.fillStyle = '#6b655a'; g.fillText(role, 40, 106);
  const r = random(3);
  let y = 156;
  for (let s = 0; s < 3; s++) {
    g.fillStyle = '#8a4a2c'; g.fillRect(40, y, 84, 8); y += 26;
    for (let i = 0; i < 4; i++) { g.fillStyle = '#bdb5a4'; g.fillRect(40, y, 210 + r() * 130, 6); y += 19; }
    y += 24;
  }
  return texture(c);
}

export function note(text: string) {
  const [c, g] = canvas(384, 288);
  g.fillStyle = '#f3dfa2'; g.fillRect(0, 0, 384, 288);
  g.fillStyle = '#1b1a17'; g.textAlign = 'center';
  g.font = 'italic 600 50px "Palatino Linotype", Palatino, Georgia, serif';
  text.split('. ').forEach((line, i, all) => g.fillText(i < all.length - 1 ? `${line}.` : line, 192, 126 + i * 68));
  return texture(c);
}

/** A flat abstract print for the canvas leaning on the wall. */
export function abstractPrint() {
  const [c, g] = canvas(360, 480);
  g.fillStyle = '#e4d8c0'; g.fillRect(0, 0, 360, 480);
  g.fillStyle = '#b4532f'; g.beginPath(); g.arc(214, 168, 104, 0, 7); g.fill();
  g.fillStyle = '#26364a'; g.beginPath(); g.moveTo(0, 480); g.lineTo(0, 300); g.bezierCurveTo(120, 220, 210, 390, 360, 280); g.lineTo(360, 480); g.fill();
  g.fillStyle = '#c99a45'; g.fillRect(52, 70, 26, 290);
  return texture(c);
}
