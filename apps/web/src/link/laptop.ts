import type { AimMessage, CreateReply, JoinReply } from '@flashlight/shared';
import type { RelaySocket } from './relay.ts';

/**
 * off      no relay address, or this device does not need one
 * waking   the relay is not ready yet
 * ready    a room exists, show the code
 * joined   the phone page is open, the torch is still off
 * lit      the phone holds the light
 * lost     the phone was holding the light and dropped
 */
export type LinkState = 'off' | 'waking' | 'ready' | 'joined' | 'lit' | 'lost';

export interface LaptopEvents {
  state(state: LinkState, torchUrl: string): void;
  aim(message: AimMessage): void;
  recentre(): void;
  roundTrip?(ms: number): void;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const RETRY_MS = [1500, 3000, 5000, 8000, 15000, 30000];

/** The laptop's side of pairing. Loads Socket.IO only once the relay has answered. */
export class LaptopLink {
  private socket: RelaySocket | null = null;
  private room: { token: string; key: string } | null = null;
  private state: LinkState = 'off';
  private wasLit = false;
  private stopped = false;
  private probes = new Map<number, number>();
  private probeId = 0;
  private readonly url: string;
  private readonly events: LaptopEvents;

  constructor(url: string, events: LaptopEvents) { this.url = url; this.events = events; }

  private set(state: LinkState) {
    this.state = state;
    this.events.state(state, this.room ? `${location.origin}/torch#${this.room.token}` : '');
  }

  async start() {
    if (!this.url) return;
    this.set('waking');
    // A sleeping free server holds the first request until it is up, so wait generously and keep asking.
    for (let i = 0; !this.stopped; i++) {
      try {
        const res = await fetch(`${this.url}/health`, { signal: AbortSignal.timeout(70_000), cache: 'no-store' });
        if (res.ok) break;
      } catch { /* not awake yet */ }
      await wait(RETRY_MS[Math.min(i, RETRY_MS.length - 1)]!);
    }
    if (this.stopped) return;
    const { openSocket } = await import('./relay.ts');
    this.connect(openSocket());
  }

  private connect(socket: RelaySocket) {
    this.socket = socket;
    socket.on('connect', () => {
      if (!this.room) return this.create();
      socket.emit('room:resume', this.room, (r: JoinReply) => {
        if (!r.ok) { this.room = null; this.create(); } else if (!r.peer) this.set(this.wasLit ? 'lost' : 'ready');
        else this.set('joined'); // the phone repeats "light on" when it sees us return
      });
    });
    socket.on('disconnect', () => { if (!this.stopped) this.set(this.state === 'lit' ? 'lost' : 'waking'); });
    socket.on('peer', ({ connected }) => {
      if (connected) this.set('joined');
      else this.set(this.wasLit ? 'lost' : 'ready');
    });
    socket.on('room:expired', () => {
      this.room = null;
      // Do not keep making rooms for a tab nobody is looking at.
      if (document.hidden) document.addEventListener('visibilitychange', () => this.create(), { once: true });
      else this.create();
    });
    socket.on('msg', (m) => {
      switch (m.type) {
        case 'aim': if (this.state === 'lit') this.events.aim(m); break;
        case 'light': this.wasLit = m.on; this.set(m.on ? 'lit' : 'joined'); break;
        case 'recentre': this.events.recentre(); break;
        case 'probe-ack': {
          const sent = this.probes.get(m.id);
          if (sent !== undefined) { this.probes.clear(); this.events.roundTrip?.(performance.now() - sent); }
        }
      }
    });
  }

  private create() {
    this.wasLit = false;
    this.set('waking');
    this.socket?.emit('room:create', (r: CreateReply) => {
      if (r.ok) { this.room = r; this.set('ready'); } else setTimeout(() => { if (!this.stopped) this.create(); }, 60_000);
    });
  }

  found(count: number) { if (this.state === 'lit') this.socket?.emit('msg', { type: 'found', count }); }

  /** Measures laptop → relay → phone → relay → laptop. */
  probe() {
    const id = ++this.probeId;
    this.probes.set(id, performance.now());
    this.socket?.volatile.emit('msg', { type: 'probe', id });
  }

  stop() { this.stopped = true; this.socket?.disconnect(); }
}
