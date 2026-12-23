import { io, type Socket } from 'socket.io-client';
import type { ClientToServer, ServerToClient } from '@flashlight/shared';

export type RelaySocket = Socket<ServerToClient, ClientToServer>;

export const relayUrl = (import.meta.env.VITE_RELAY_URL ?? '').trim().replace(/\/+$/, '');

export const openSocket = (): RelaySocket => io(relayUrl, {
  transports: ['websocket', 'polling'],
  tryAllTransports: true,
  reconnectionDelay: 400,
  reconnectionDelayMax: 4000,
  timeout: 8000,
});
