import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import { afterEach, describe, expect, it } from 'vitest';
import type { ClientToServer, CreateReply, JoinReply, ServerToClient } from '@flashlight/shared';
import { createRelay, type RelayOptions } from '../src/relay.ts';

type Client = Socket<ServerToClient, ClientToServer>;
const ORIGIN = 'https://site.test';
let relay: ReturnType<typeof createRelay>;
let url = '';
const clients: Client[] = [];

async function start(options: Partial<RelayOptions> = {}) {
  relay = createRelay({ origins: [ORIGIN], ...options });
  await new Promise<void>((r) => relay.http.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${(relay.http.address() as AddressInfo).port}`;
}
async function client(origin = ORIGIN): Promise<Client> {
  const c: Client = connect(url, { transports: ['websocket'], forceNew: true, reconnection: false, extraHeaders: { origin } });
  clients.push(c);
  await new Promise<void>((resolve, reject) => { c.on('connect', resolve); c.on('connect_error', reject); });
  return c;
}
const create = (c: Client) => new Promise<CreateReply>((r) => c.emit('room:create', r));
const join = (c: Client, token: string, key?: string) => new Promise<JoinReply>((r) => c.emit('room:join', key ? { token, key } : { token }, r));
const resume = (c: Client, token: string, key: string) => new Promise<JoinReply>((r) => c.emit('room:resume', { token, key }, r));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const next = <E extends keyof ServerToClient>(c: Client, e: E) =>
  new Promise<Parameters<ServerToClient[E]>[0]>((r) => (c as unknown as Socket).once(e as string, r));

async function pair() {
  const laptop = await client(); const phone = await client();
  const room = await create(laptop); if (!room.ok) throw new Error(room.error);
  const arrived = next(laptop, 'peer');
  const joined = await join(phone, room.token); if (!joined.ok) throw new Error(joined.error);
  await arrived;
  return { laptop, phone, token: room.token, laptopKey: room.key, phoneKey: joined.key };
}

afterEach(async () => { clients.splice(0).forEach((c) => c.disconnect()); await relay.close(); });

describe('pairing', () => {
  it('gives a long random token and passes messages both ways', async () => {
    await start();
    const { laptop, phone, token } = await pair();
    expect(token).toMatch(/^[\w-]{32}$/);
    const aim = next(laptop, 'msg'); phone.emit('msg', { type: 'aim', yaw: 12, pitch: -3, t: 5 });
    expect(await aim).toEqual({ type: 'aim', yaw: 12, pitch: -3, t: 5 });
    const found = next(phone, 'msg'); laptop.emit('msg', { type: 'found', count: 1 });
    expect(await found).toEqual({ type: 'found', count: 1 });
  });
  it('turns a second phone away', async () => {
    await start();
    const { token } = await pair();
    expect(await join(await client(), token)).toEqual({ ok: false, error: 'room-full' });
  });
  it('refuses unknown rooms and malformed tokens', async () => {
    await start();
    expect(await join(await client(), 'a'.repeat(32))).toEqual({ ok: false, error: 'room-not-found' });
    expect(await join(await client(), 'short')).toEqual({ ok: false, error: 'bad-request' });
  });
});

describe('expiry', () => {
  it('expires an unused room and tells the laptop', async () => {
    await start({ unusedRoomMs: 80 });
    const laptop = await client(); const room = await create(laptop);
    await next(laptop, 'room:expired');
    expect(relay.roomCount()).toBe(0);
    expect(await join(await client(), room.ok ? room.token : '')).toEqual({ ok: false, error: 'room-not-found' });
  });
  it('keeps a paired room, then expires it after both sides leave', async () => {
    await start({ unusedRoomMs: 60, abandonedRoomMs: 120 });
    const { laptop, phone } = await pair();
    await wait(120); expect(relay.roomCount()).toBe(1);
    const gone = next(laptop, 'peer'); phone.disconnect(); await gone;
    await wait(160); expect(relay.roomCount()).toBe(1); // the laptop is still there
    laptop.disconnect(); await wait(50); expect(relay.roomCount()).toBe(1);
    await wait(160); expect(relay.roomCount()).toBe(0);
  });
});

describe('bad messages', () => {
  it('drops unknown types, wrong roles, non-finite and out-of-range numbers', async () => {
    await start();
    const { laptop, phone } = await pair();
    const seen: unknown[] = []; laptop.on('msg', (m) => seen.push(m));
    const bad: unknown[] = [
      null, 'aim', [], { type: 'shutdown' }, { type: 'found', count: 1 }, { type: 'aim', yaw: 1, pitch: 1 },
      { type: 'aim', yaw: NaN, pitch: 0, t: 1 }, { type: 'aim', yaw: Infinity, pitch: 0, t: 1 }, { type: 'aim', yaw: 181, pitch: 0, t: 1 },
      { type: 'aim', yaw: '5', pitch: 0, t: 1 }, { type: 'light', on: 'yes' },
    ];
    for (const m of bad) (phone as Socket).emit('msg', m);
    (phone as Socket).emit('msg', { type: 'aim', yaw: 1, pitch: 2, t: 3, extra: 'dropped' });
    await wait(80);
    expect(seen).toEqual([{ type: 'aim', yaw: 1, pitch: 2, t: 3 }]);
  });
  it('disconnects a client that keeps sending junk or one oversized message', async () => {
    await start();
    const a = await client(); const goneA = next(a as never, 'disconnect' as never);
    for (let i = 0; i < 60; i++) (a as Socket).emit('nonsense', i);
    await goneA;
    const { phone } = await pair(); const goneB = next(phone as never, 'disconnect' as never);
    (phone as Socket).emit('msg', { type: 'light', on: true, pad: 'x'.repeat(4000) });
    await goneB;
  });
  it('survives calls without a reply function', async () => {
    await start();
    const c = await client();
    (c as Socket).emit('room:create'); (c as Socket).emit('room:join', null); (c as Socket).emit('room:resume', { token: 1 });
    expect((await create(c)).ok).toBe(true);
  });
});

describe('limits', () => {
  it('drops messages above the rate, then lets them through again', async () => {
    await start({ messagesPerSecond: 20 });
    const { laptop, phone } = await pair();
    let seen = 0; laptop.on('msg', () => seen++);
    for (let i = 0; i < 200; i++) phone.emit('msg', { type: 'recentre' });
    await wait(80);
    expect(seen).toBeGreaterThanOrEqual(20); expect(seen).toBeLessThan(30);
    const before = seen; await wait(300); phone.emit('msg', { type: 'recentre' }); await wait(50);
    expect(seen).toBe(before + 1);
  });
  it('limits rooms per address', async () => {
    await start({ roomsPerIp: 3 });
    const results = [];
    for (let i = 0; i < 4; i++) results.push((await create(await client())).ok);
    expect(results).toEqual([true, true, true, false]);
  });
});

describe('reconnecting', () => {
  it('lets the same phone back in while a stranger is refused', async () => {
    await start();
    const { laptop, phone, token, phoneKey } = await pair();
    const gone = next(laptop, 'peer'); phone.disconnect();
    expect(await gone).toEqual({ connected: false });
    expect(await join(await client(), token)).toEqual({ ok: false, error: 'room-full' });
    const back = next(laptop, 'peer'); const again = await client();
    expect(await join(again, token, phoneKey)).toEqual({ ok: true, key: phoneKey, peer: true });
    expect(await back).toEqual({ connected: true });
    const aim = next(laptop, 'msg'); again.emit('msg', { type: 'light', on: true });
    expect(await aim).toEqual({ type: 'light', on: true });
  });
  it('frees the place once the hold is over', async () => {
    await start({ phoneHoldMs: 60 });
    const { laptop, phone, token } = await pair();
    const gone = next(laptop, 'peer'); phone.disconnect(); await gone; await wait(80);
    expect((await join(await client(), token)).ok).toBe(true);
  });
  it('lets the laptop resume only with its own key', async () => {
    await start();
    const { laptop, phone, token, laptopKey, phoneKey } = await pair();
    const gone = next(phone, 'peer'); laptop.disconnect(); await gone;
    expect((await resume(await client(), token, phoneKey)).ok).toBe(false);
    expect(await resume(await client(), token, laptopKey)).toEqual({ ok: true, key: laptopKey, peer: true });
  });
});

describe('who may connect', () => {
  it('refuses other websites and requests without an origin', async () => {
    await start();
    await expect(client('https://evil.test')).rejects.toThrow();
    await expect(client('')).rejects.toThrow();
  });
  it('answers /health with CORS for the website only', async () => {
    await start();
    const ok = await fetch(`${url}/health`, { headers: { origin: ORIGIN } });
    expect(await ok.json()).toEqual({ ok: true });
    expect(ok.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect((await fetch(`${url}/health`, { headers: { origin: 'https://evil.test' } })).headers.get('access-control-allow-origin')).toBeNull();
    expect((await fetch(`${url}/anything`)).status).toBe(404);
  });
});
