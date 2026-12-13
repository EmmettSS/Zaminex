/** SSE carries change hints. REST is authoritative on every connection/recovery. */
export function startInboxRealtime(refresh: (signal: AbortSignal) => Promise<unknown>, onExpired?: () => void): () => void {
  let source: EventSource | null = null;
  let stopped = false;
  let refreshing = false;
  let dirty = false;
  let fallback: ReturnType<typeof setInterval> | undefined;
  let reconnect: ReturnType<typeof setTimeout> | undefined;
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  let pending: ReturnType<typeof setTimeout> | undefined;
  let retryMs = 3000;
  let snapshotRetry: ReturnType<typeof setTimeout> | undefined;
  let snapshotRetryMs = 3000;
  let request: AbortController | undefined;

  async function sync() {
    if (stopped) return;
    if (typeof document !== 'undefined' && document.hidden) { dirty = true; return; }
    if (refreshing) { dirty = true; return; }
    refreshing = true;
    dirty = false;
    request = new AbortController();
    const timeout = setTimeout(() => request?.abort(), 10000);
    try {
      await refresh(request.signal);
      clearTimeout(snapshotRetry); snapshotRetry = undefined; snapshotRetryMs = 3000;
    } catch {
      // A healthy stream cannot recover a failed REST snapshot by itself.
      if (!stopped && !snapshotRetry) {
        snapshotRetry = setTimeout(() => { snapshotRetry = undefined; void sync(); }, snapshotRetryMs);
        snapshotRetryMs = Math.min(snapshotRetryMs * 2, 30000);
      }
    }
    finally {
      clearTimeout(timeout); request = undefined;
      refreshing = false;
      if (dirty && !stopped) { dirty = false; schedule(); }
    }
  }
  function schedule() {
    if (!pending && !stopped) pending = setTimeout(() => { pending = undefined; void sync(); }, 100);
  }
  function poll() {
    if (fallback || stopped) return;
    void sync();
    fallback = setInterval(() => { if (!snapshotRetry) void sync(); }, 5000);
  }
  function healthy() {
    clearTimeout(watchdog);
    watchdog = setTimeout(disconnected, 45000);
  }
  function disconnected() {
    if (stopped) return;
    source?.close(); source = null;
    clearTimeout(watchdog);
    poll();
    if (!reconnect) {
      reconnect = setTimeout(() => { reconnect = undefined; connect(); }, retryMs);
      retryMs = Math.min(retryMs * 2, 30000);
    }
  }
  function stop() {
    stopped = true;
    if (typeof window !== 'undefined') window.removeEventListener('focus', resume);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', resume);
    request?.abort(); source?.close(); source = null;
    clearInterval(fallback); clearTimeout(reconnect); clearTimeout(watchdog); clearTimeout(pending); clearTimeout(snapshotRetry);
  }
  function connect() {
    if (stopped) return;
    if (typeof EventSource === 'undefined') { poll(); return; }
    try { source = new EventSource('/common/api/notifications/stream/'); }
    catch { disconnected(); return; }
    const current = source;
    const listen = (name: string, handler: () => void) => current.addEventListener(name, () => {
      if (!stopped && source === current) handler();
    });
    listen('ready', () => {
      retryMs = 3000;
      clearInterval(fallback); fallback = undefined;
      healthy(); schedule();
    });
    listen('heartbeat', healthy);
    listen('changed', () => { healthy(); schedule(); });
    listen('degraded', disconnected);
    listen('auth-expired', () => { stop(); onExpired?.(); });
    current.onerror = () => { if (!stopped && source === current) disconnected(); };
    healthy();
  }
  function resume() {
    if (typeof document === 'undefined' || !document.hidden) schedule();
  }
  if (typeof window !== 'undefined') window.addEventListener('focus', resume);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', resume);
  connect();
  return stop;
}
