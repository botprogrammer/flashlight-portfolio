import { isToken, type JoinError, type LaptopMessage, type PhoneMessage } from '@flashlight/shared';
import { openSocket, type RelaySocket } from './relay.ts';

export type PhoneState = { kind: 'connecting' } | { kind: 'ready' } | { kind: 'alone' } | { kind: 'refused'; reason: JoinError };

export interface PhoneEvents {
  state(state: PhoneState): void;
  message(message: LaptopMessage): void;
}

const SEND_EVERY_MS = 1000 / 30;
/** Repeat an unchanged value this often, in case the last one was dropped. */
const REPEAT_MS = 250;

export class PhoneLink {
  private socket: RelaySocket;
  private latest: { yaw: number; pitch: number } | null = null;
  private dirty = false;
  private lastSent = 0;
  private light = false;
  private key: string | undefined;

  constructor(token: string, events: PhoneEvents) {
    const store = `torch:${token}`;
    try { const k = sessionStorage.getItem(store); if (isToken(k)) this.key = k; } catch { /* storage can be blocked */ }
    this.socket = openSocket();
    this.socket.on('connect', () => {
      this.socket.emit('room:join', this.key ? { token, key: this.key } : { token }, (r) => {
        if (!r.ok) { events.state({ kind: 'refused', reason: r.error }); this.socket.disconnect(); return; }
        this.key = r.key;
        try { sessionStorage.setItem(store, r.key); } catch { /* fine without it */ }
        events.state({ kind: r.peer ? 'ready' : 'alone' });
        if (this.light) this.send({ type: 'light', on: true });
      });
    });
    this.socket.on('disconnect', (why) => { if (why !== 'io client disconnect') events.state({ kind: 'connecting' }); });
    this.socket.on('peer', ({ connected }) => {
      events.state({ kind: connected ? 'ready' : 'alone' });
      if (connected && this.light) this.send({ type: 'light', on: true });
    });
    this.socket.on('room:expired', () => { events.state({ kind: 'refused', reason: 'room-not-found' }); this.socket.disconnect(); });
    this.socket.on('msg', (m) => {
      if (m.type === 'probe') this.socket.volatile.emit('msg', { type: 'probe-ack', id: m.id });
      else if (m.type === 'found') events.message(m);
    });
    setInterval(() => this.flush(), SEND_EVERY_MS);
    // A phone that was locked may have a dead connection that has not noticed yet.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.socket.disconnected && this.socket.active) this.socket.connect();
    });
  }

  private send(message: PhoneMessage) { if (this.socket.connected) this.socket.emit('msg', message); }

  setLight(on: boolean) { this.light = on; this.send({ type: 'light', on }); }
  recentre() { this.send({ type: 'recentre' }); }

  /** Overwrites whatever has not been sent yet. There is never a queue. */
  aim(yaw: number, pitch: number) { this.latest = { yaw, pitch }; this.dirty = true; }

  private flush() {
    const now = performance.now();
    if (!this.light || !this.latest || !this.socket.connected) return;
    if (!this.dirty && now - this.lastSent < REPEAT_MS) return;
    this.dirty = false;
    this.lastSent = now;
    this.socket.volatile.emit('msg', { type: 'aim', ...this.latest, t: now });
  }
}
