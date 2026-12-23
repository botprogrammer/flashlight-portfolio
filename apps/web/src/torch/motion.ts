import { PhonePointer } from '@flashlight/shared';

type PermissionedEvent = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<PermissionState> };

/** Must be called inside a tap: iPhones, and now Chrome too, only allow the question then. */
export async function askForMotion(): Promise<boolean> {
  if (typeof DeviceOrientationEvent === 'undefined') return false;
  const { requestPermission } = DeviceOrientationEvent as PermissionedEvent;
  if (!requestPermission) return true;
  try { return (await requestPermission.call(DeviceOrientationEvent)) === 'granted'; } catch { return false; }
}

/** Reports direction from the saved centre. `missing` fires if no usable reading arrives in time. */
export function watchMotion(on: (yaw: number, pitch: number) => void, missing: () => void) {
  const pointer = new PhonePointer();
  let seen = false;
  const handle = (e: DeviceOrientationEvent) => {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    seen = true;
    const { yaw, pitch } = pointer.read(e.alpha, e.beta, e.gamma);
    on(yaw, pitch);
  };
  addEventListener('deviceorientation', handle);
  const timer = setTimeout(() => { if (!seen) { stop(); missing(); } }, 1200);
  const stop = () => { clearTimeout(timer); removeEventListener('deviceorientation', handle); };
  return { recentre: () => pointer.recentre(), stop };
}
