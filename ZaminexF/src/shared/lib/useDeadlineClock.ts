import { useSyncExternalStore } from 'react';
let now = Date.now();
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();
const tick = () => { now = Date.now(); listeners.forEach(listener => listener()); };
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) { now=Date.now();timer=setInterval(tick,30000); window.addEventListener('focus',tick); }
  return () => { listeners.delete(listener); if (!listeners.size) {clearInterval(timer);timer=undefined;window.removeEventListener('focus',tick);} };
}
export const useDeadlineClock = () => useSyncExternalStore(subscribe, () => now, () => 0);
