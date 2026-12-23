/** Every sound is made here, in code. Nothing is created until someone switches sound on. */
let ctx: AudioContext | null = null;
let out: GainNode;
let tone: GainNode;
let on = false;

function start() {
  ctx = new AudioContext();
  out = ctx.createGain(); out.gain.value = 0.7; out.connect(ctx.destination);
  // Room tone: brown noise through a low filter, looped.
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate), data = buffer.getChannelData(0);
  let v = 0;
  for (let i = 0; i < data.length; i++) { v = (v + (Math.random() * 2 - 1) * 0.02) / 1.02; data[i] = v * 3; }
  const fade = ctx.sampleRate / 2; // cross-fade the ends so the loop has no click
  for (let i = 0; i < fade; i++) { const k = i / fade; data[i] = data[i]! * k + data[data.length - fade + i]! * (1 - k); }
  const noise = ctx.createBufferSource(); noise.buffer = buffer; noise.loop = true; noise.loopEnd = 5.5;
  const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 240;
  tone = ctx.createGain(); tone.gain.value = 0;
  noise.connect(low).connect(tone).connect(out); noise.start();
}

function note(frequency: number, at: number, length: number, level: number, type: OscillatorType = 'sine') {
  if (!ctx || !on) return;
  const t = ctx.currentTime + at, osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.value = frequency;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(g).connect(out); osc.start(t); osc.stop(t + length + 0.05);
}

export function setSound(next: boolean) {
  on = next;
  if (on && !ctx) start();
  if (!ctx) return;
  if (on) void ctx.resume();
  tone.gain.setTargetAtTime(on ? 0.16 : 0, ctx.currentTime, 0.6);
  if (on) click();
}

/** A switch: two tiny knocks. */
export function click() { note(1900, 0, 0.025, 0.12, 'square'); note(720, 0.012, 0.05, 0.16, 'triangle'); }

const NOTES = { monitor: 293.7, chess: 349.2, poster: 440, drawer: 523.3, secret: 659.3 };
export function discovered(id: keyof typeof NOTES) { const f = NOTES[id]; note(f, 0, 1.6, 0.13); note(f * 2.01, 0.05, 1.1, 0.045); note(f * 1.5, 0.12, 1.4, 0.05); }
export function lightsOn() { [146.8, 220, 293.7, 349.2, 440].forEach((f, i) => note(f, 2.1 + i * 0.09, 3.4, 0.07)); }
