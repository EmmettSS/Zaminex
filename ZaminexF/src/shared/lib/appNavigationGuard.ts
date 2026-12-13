/** App navigation asks the mounted editor to own its discard dialog. */
const LEAVE_EVENT = 'zaminex:request-navigation';
const POSITION = '__zaminexNavigationPosition';
export function listenForAppNavigation(block: (proceed: () => void) => void) {
  const listener = (event: Event) => {
    event.preventDefault();
    block((event as CustomEvent<{ proceed: () => void }>).detail.proceed);
  };
  window.addEventListener(LEAVE_EVENT, listener);
  return () => window.removeEventListener(LEAVE_EVENT, listener);
}
export function requestAppNavigation(proceed: () => void): boolean {
  const event = new CustomEvent(LEAVE_EVENT, { cancelable: true, detail: { proceed } });
  if (!window.dispatchEvent(event)) return false;
  proceed();
  return true;
}
function ensurePosition() {
  const state = window.history.state || {};
  if (typeof state[POSITION] !== 'number') window.history.replaceState({ ...state, [POSITION]: 0 }, '', window.location.href);
  return window.history.state[POSITION] as number;
}
export function pushAppHistory(state: Record<string, unknown>, destination: string) {
  const position = ensurePosition();
  window.history.pushState({ ...state, [POSITION]: position + 1 }, '', destination);
}
export function replaceAppHistory(state: Record<string, unknown>, destination: string) {
  const position = ensurePosition();
  window.history.replaceState({ ...state, [POSITION]: position }, '', destination);
}
function snapshot() {
  const position = ensurePosition();
  return { url: window.location.href, state: window.history.state, position };
}
/** Restore the accepted history entry while the editor asks, then replay confirmed Back/Forward. */
export function createGuardedPopState(applyRoute: () => void) {
  let accepted = snapshot();
  let restoring = false;
  let replayPending = false;
  let allowReplay = false;
  let replay = () => {};
  const handle = (event: PopStateEvent) => {
    if (restoring) {
      restoring = false;
      if (replayPending) { replayPending = false; replay(); }
      return;
    }
    if (allowReplay || event.state?.appNavigationConfirmed) {
      allowReplay = false; accepted = snapshot(); applyRoute(); return;
    }
    const target = snapshot();
    const delta = target.position - accepted.position;
    let deferred = false;
    replay = () => {
      if (restoring) { replayPending = true; return; }
      if (delta) { allowReplay = true; window.history.go(delta); }
      else { window.history.replaceState(target.state, '', target.url); accepted = target; applyRoute(); }
    };
    const allowed = requestAppNavigation(() => {
      if (deferred) replay();
      else { accepted = target; applyRoute(); }
    });
    if (!allowed) {
      deferred = true;
      if (delta) { restoring = true; window.history.go(-delta); }
      else window.history.replaceState(accepted.state, '', accepted.url);
    }
  };
  handle.acceptCurrent = () => { accepted = snapshot(); };
  return handle;
}
