import type { ObjectId } from '@flashlight/shared';
import type { LinkState } from './link/laptop.ts';
import type { HotId } from './room/objects.ts';
import type { Rects } from './room/room.ts';

export interface State {
  /** dark: exploring. ending: the ceiling light is coming on. lit: the whole room is visible. */
  phase: 'dark' | 'ending' | 'lit';
  /** The room has loaded and is being drawn. */
  ready: boolean;
  /** The visitor has moved the light at least once. */
  moved: boolean;
  found: ObjectId[];
  secret: boolean;
  caption: HotId | null;
  rects: Rects | null;
  link: LinkState;
  torchUrl: string;
  sound: boolean;
  notice: string;
}

let state: State = {
  phase: 'dark', ready: false, moved: false, found: [], secret: false, caption: null, rects: null, link: 'off', torchUrl: '', sound: false, notice: '',
};
const listeners = new Set<() => void>();

export const get = () => state;
export function set(change: Partial<State>) {
  state = { ...state, ...change };
  listeners.forEach((l) => l());
}
export const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

let timer = 0;
/** A small message that leaves by itself. */
export function notify(text: string) {
  set({ notice: text });
  clearTimeout(timer);
  timer = window.setTimeout(() => set({ notice: '' }), 5000);
}
