import { afterEach, expect, it, vi } from 'vitest';
import { apiFetch, readJson } from './apiClient';
import { subscribeToToasts, toast } from './utils';
afterEach(() => vi.unstubAllGlobals());
it('delivers errors emitted before the host subscribes', () => {
  toast({ type: 'error', message: 'early error' });
  const listener = vi.fn(); const unsubscribe = subscribeToToasts(listener); unsubscribe();
  expect(listener).toHaveBeenCalledWith({ type: 'error', message: 'early error' });
});
it('reports HTML failures safely without consuming the response', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>private traceback</html>', { status: 500 })));
  const listener = vi.fn(); const unsubscribe = subscribeToToasts(listener);
  try {
    const response = await apiFetch('/crm/api/finance/');
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ type: 'error', message: expect.stringContaining('500') }));
    expect(JSON.stringify(listener.mock.calls)).not.toContain('private traceback');
    await expect(readJson(response)).rejects.toThrow('500');
  } finally { unsubscribe(); }
});
it('reports validation details from unsuccessful JSON responses', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ amount: ['مبلغ معتبر نیست'] }), { status: 400, headers: { 'Content-Type': 'application/json' } })));
  const listener = vi.fn(); const unsubscribe = subscribeToToasts(listener);
  try { await apiFetch('/api/save'); expect(listener).toHaveBeenCalledWith({ type: 'error', message: 'مبلغ معتبر نیست' }); }
  finally { unsubscribe(); }
});
it('reports network failure but not intentional cancellation', async () => {
  const listener = vi.fn(); const unsubscribe = subscribeToToasts(listener);
  try {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(apiFetch('/api/load')).rejects.toThrow(); expect(listener).toHaveBeenCalledTimes(1);
    listener.mockClear();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('aborted', 'AbortError')));
    await expect(apiFetch('/api/load')).rejects.toThrow(); expect(listener).not.toHaveBeenCalled();
  } finally { unsubscribe(); }
});
it('does not announce a CSRF rejection recovered by the automatic retry', async () => {
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'CSRF Failed: stale token' }), { status: 403, headers: { 'Content-Type': 'application/json' } }))
    .mockResolvedValueOnce(new Response('login'))
    .mockResolvedValueOnce(new Response('{}', { headers: { 'Content-Type': 'application/json' } })));
  const listener = vi.fn(); const unsubscribe = subscribeToToasts(listener);
  try {
    const response = await apiFetch('/api/save', { method: 'POST' });
    expect(response.ok).toBe(true); expect(listener).not.toHaveBeenCalled();
  } finally { unsubscribe(); }
});
it('announces interrupted response bodies', async () => {
  const response = new Response('');
  vi.spyOn(response, 'text').mockRejectedValue(new TypeError('stream interrupted'));
  const listener = vi.fn(); const unsubscribe = subscribeToToasts(listener);
  try {
    await expect(readJson(response)).rejects.toThrow('دریافت پاسخ سرور کامل نشد');
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
  } finally { unsubscribe(); }
});
