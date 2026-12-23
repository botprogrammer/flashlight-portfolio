import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage } from 'node:http';
import { Server, type Socket } from 'socket.io';
import {
  isToken, parseLaptopMessage, parsePhoneMessage,
  type ClientToServer, type CreateReply, type JoinReply, type ServerToClient,
} from '@flashlight/shared';
import { TokenBucket, WindowCounter } from './limits.ts';

export interface RelayOptions {
  /** Exact website addresses allowed to connect. */
  origins: string[];
  /** Read the visitor's address from X-Forwarded-For. Only behind a host's proxy. */
  trustProxy?: boolean;
  unusedRoomMs?: number;
  abandonedRoomMs?: number;
  /** How long a dropped phone's place is kept for that phone alone. */
  phoneHoldMs?: number;
  messagesPerSecond?: number;
  roomsPerIp?: number;
  joinsPerIp?: number;
  windowMs?: number;
  maxRooms?: number;
}

type Role = 'laptop' | 'phone';
interface SocketData { room?: Room; role?: Role; strikes: number; bucket: TokenBucket; ip: string }
type RelaySocket = Socket<ClientToServer, ServerToClient, Record<string, never>, SocketData>;

interface Room {
  token: string;
  laptopKey: string;
  phoneKey: string | null;
  laptop: RelaySocket | null;
  phone: RelaySocket | null;
  phoneLeftAt: number;
  paired: boolean;
  timer: NodeJS.Timeout | null;
}

const MAX_STRIKES = 40;
const secret = () => randomBytes(24).toString('base64url');
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function createRelay(options: RelayOptions) {
  const {
    origins, trustProxy = false, unusedRoomMs = 10 * 60_000, abandonedRoomMs = 2 * 60_000, phoneHoldMs = 15_000,
    messagesPerSecond = 60, roomsPerIp = 20, joinsPerIp = 60, windowMs = 10 * 60_000, maxRooms = 2000,
  } = options;
  const allowed = new Set(origins);
  const rooms = new Map<string, Room>();
  const creates = new WindowCounter(roomsPerIp, windowMs);
  const joins = new WindowCounter(joinsPerIp, windowMs);

  const http = createServer((req, res) => {
    const origin = req.headers.origin;
    if (origin && allowed.has(origin)) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET' && req.url?.split('?')[0] === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"ok":true}');
    } else {
      res.writeHead(404).end();
    }
  });

  const io = new Server<ClientToServer, ServerToClient, Record<string, never>, SocketData>(http, {
    serveClient: false,
    maxHttpBufferSize: 2048,
    pingInterval: 5000,
    pingTimeout: 5000,
    perMessageDeflate: false,
    cors: { origin: [...allowed], methods: ['GET', 'POST'] },
    // CORS alone does not cover WebSockets, so the origin is checked here for every transport.
    allowRequest: (req, done) => done(null, allowed.has(req.headers.origin ?? '')),
  });

  function addressOf(req: IncomingMessage): string {
    const forwarded = req.headers['x-forwarded-for'];
    const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim();
    return (trustProxy && first) || req.socket.remoteAddress || 'unknown';
  }

  function setExpiry(room: Room, ms: number | null) {
    if (room.timer) clearTimeout(room.timer);
    room.timer = ms === null ? null : setTimeout(() => remove(room), ms);
    room.timer?.unref();
  }

  function remove(room: Room) {
    setExpiry(room, null);
    rooms.delete(room.token);
    for (const s of [room.laptop, room.phone]) {
      if (!s) continue;
      s.data.room = undefined;
      s.data.role = undefined;
      s.emit('room:expired');
    }
  }

  function attach(room: Room, role: Role, socket: RelaySocket) {
    const old = room[role];
    if (old && old !== socket) { old.data.room = undefined; old.disconnect(true); }
    room[role] = socket;
    socket.data.room = room;
    socket.data.role = role;
    if (room.laptop && room.phone) room.paired = true;
    if (room.paired) setExpiry(room, null);
    other(room, role)?.emit('peer', { connected: true });
  }

  const other = (room: Room, role: Role) => (role === 'phone' ? room.laptop : room.phone);

  function leave(socket: RelaySocket) {
    const { room, role } = socket.data;
    if (!room || !role || room[role] !== socket) return;
    room[role] = null;
    socket.data.room = undefined;
    if (role === 'phone') room.phoneLeftAt = Date.now();
    other(room, role)?.emit('peer', { connected: false });
    if (room.paired && !room.laptop && !room.phone) setExpiry(room, abandonedRoomMs);
  }

  io.on('connection', (socket: RelaySocket) => {
    socket.data.strikes = 0;
    socket.data.bucket = new TokenBucket(messagesPerSecond, messagesPerSecond);
    socket.data.ip = addressOf(socket.request);

    const strike = () => { if (++socket.data.strikes >= MAX_STRIKES) socket.disconnect(true); };
    const known = new Set(['room:create', 'room:resume', 'room:join', 'msg']);
    socket.onAny((event: string) => { if (!known.has(event)) strike(); });

    socket.on('room:create', (reply) => {
      if (typeof reply !== 'function') return strike();
      const answer = reply as (r: CreateReply) => void;
      if (!creates.take(socket.data.ip) || rooms.size >= maxRooms) return answer({ ok: false, error: 'rate-limited' });
      if (socket.data.room) {
        if (socket.data.role === 'phone') return answer({ ok: false, error: 'bad-request' });
        remove(socket.data.room);
      }
      const room: Room = {
        token: secret(), laptopKey: secret(), phoneKey: null, laptop: null, phone: null, phoneLeftAt: 0, paired: false, timer: null,
      };
      rooms.set(room.token, room);
      setExpiry(room, unusedRoomMs);
      attach(room, 'laptop', socket);
      answer({ ok: true, token: room.token, key: room.laptopKey });
    });

    /** Shared checks for coming back to, or joining, an existing room. */
    function find(args: unknown, answer: (r: JoinReply) => void): { room: Room; key: string | null } | null {
      const { token, key } = (typeof args === 'object' && args !== null ? args : {}) as { token?: unknown; key?: unknown };
      if (!isToken(token) || (key !== undefined && !isToken(key)) || socket.data.room) {
        strike(); answer({ ok: false, error: 'bad-request' }); return null;
      }
      if (!joins.take(socket.data.ip)) { answer({ ok: false, error: 'rate-limited' }); return null; }
      const room = rooms.get(token);
      if (!room) { answer({ ok: false, error: 'room-not-found' }); return null; }
      return { room, key: key ?? null };
    }

    socket.on('room:resume', (args, reply) => {
      if (typeof reply !== 'function') return strike();
      const hit = find(args, reply);
      if (!hit) return;
      if (!hit.key || !same(hit.key, hit.room.laptopKey)) return reply({ ok: false, error: 'room-not-found' });
      attach(hit.room, 'laptop', socket);
      reply({ ok: true, key: hit.room.laptopKey, peer: hit.room.phone !== null });
    });

    socket.on('room:join', (args, reply) => {
      if (typeof reply !== 'function') return strike();
      const hit = find(args, reply);
      if (!hit) return;
      const { room, key } = hit;
      const returning = room.phoneKey !== null && key !== null && same(key, room.phoneKey);
      const held = room.phoneKey !== null && Date.now() - room.phoneLeftAt < phoneHoldMs;
      if (!returning && (room.phone || held)) return reply({ ok: false, error: 'room-full' });
      if (!returning) room.phoneKey = secret();
      attach(room, 'phone', socket);
      reply({ ok: true, key: room.phoneKey!, peer: room.laptop !== null });
    });

    socket.on('msg', (raw: unknown) => {
      const { room, role } = socket.data;
      if (!room || !role) return strike();
      if (!socket.data.bucket.take()) return;
      const message = role === 'phone' ? parsePhoneMessage(raw) : parseLaptopMessage(raw);
      if (!message) return strike();
      const peer = other(room, role);
      // Aim is only worth having fresh: volatile drops it when the pipe is busy instead of queueing.
      if (message.type === 'aim') peer?.volatile.emit('msg', message);
      else peer?.emit('msg', message);
    });

    socket.on('disconnect', () => leave(socket));
  });

  return {
    http, io,
    roomCount: () => rooms.size,
    async close() {
      creates.stop(); joins.stop();
      for (const room of rooms.values()) setExpiry(room, null);
      rooms.clear();
      await io.close();
    },
  };
}
