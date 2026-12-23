/**
 * Everything the laptop, the phone and the relay say to each other.
 * The relay validates with these same functions, so there is one definition.
 */

export const OBJECT_IDS = ['monitor', 'chess', 'poster', 'drawer'] as const;
export type ObjectId = (typeof OBJECT_IDS)[number];

/** Where the phone points, in degrees from the centre saved on tap. `t` is the phone's own clock in ms. */
export interface AimMessage { type: 'aim'; yaw: number; pitch: number; t: number }
/** The torch was switched on or off. */
export interface LightMessage { type: 'light'; on: boolean }
/** The phone re-centred, so the laptop should forget its smoothing history. */
export interface RecentreMessage { type: 'recentre' }
/** Laptop to phone and back: measures round-trip delay. */
export interface ProbeMessage { type: 'probe'; id: number }
export interface ProbeAckMessage { type: 'probe-ack'; id: number }
/** Something was discovered on the laptop. The phone buzzes. */
export interface FoundMessage { type: 'found'; count: number }

export type PhoneMessage = AimMessage | LightMessage | RecentreMessage | ProbeAckMessage;
export type LaptopMessage = ProbeMessage | FoundMessage;

export type JoinError = 'room-not-found' | 'room-full' | 'bad-request' | 'rate-limited';
export type CreateReply = { ok: true; token: string; key: string } | { ok: false; error: JoinError };
export type JoinReply = { ok: true; key: string; peer: boolean } | { ok: false; error: JoinError };

export interface ClientToServer {
  'room:create': (reply: (r: CreateReply) => void) => void;
  'room:resume': (args: { token: string; key: string }, reply: (r: JoinReply) => void) => void;
  'room:join': (args: { token: string; key?: string }, reply: (r: JoinReply) => void) => void;
  msg: (message: PhoneMessage | LaptopMessage) => void;
}
export interface ServerToClient {
  /** The other device arrived or left. */
  peer: (state: { connected: boolean }) => void;
  'room:expired': () => void;
  msg: (message: PhoneMessage | LaptopMessage) => void;
}

/** 24 random bytes in base64url. */
export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32}$/;
export const isToken = (v: unknown): v is string => typeof v === 'string' && TOKEN_PATTERN.test(v);

const inRange = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Returns a clean copy with only the known fields, or null. */
export function parsePhoneMessage(raw: unknown): PhoneMessage | null {
  if (!isRecord(raw)) return null;
  switch (raw.type) {
    case 'aim':
      return inRange(raw.yaw, -180, 180) && inRange(raw.pitch, -180, 180) && inRange(raw.t, 0, 1e12)
        ? { type: 'aim', yaw: raw.yaw, pitch: raw.pitch, t: raw.t }
        : null;
    case 'light':
      return typeof raw.on === 'boolean' ? { type: 'light', on: raw.on } : null;
    case 'recentre':
      return { type: 'recentre' };
    case 'probe-ack':
      return inRange(raw.id, 0, 1e9) ? { type: 'probe-ack', id: raw.id } : null;
    default:
      return null;
  }
}

export function parseLaptopMessage(raw: unknown): LaptopMessage | null {
  if (!isRecord(raw)) return null;
  switch (raw.type) {
    case 'probe':
      return inRange(raw.id, 0, 1e9) ? { type: 'probe', id: raw.id } : null;
    case 'found':
      return inRange(raw.count, 0, OBJECT_IDS.length) ? { type: 'found', count: raw.count } : null;
    default:
      return null;
  }
}
