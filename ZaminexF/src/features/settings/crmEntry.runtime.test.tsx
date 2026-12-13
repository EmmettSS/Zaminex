// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CRMEntrySettings } from './components/CRMEntrySettings';
import { subscribeToToasts } from '../../shared/lib/utils';
const notifications = vi.fn();
let unsubscribe: () => void;
beforeEach(() => { notifications.mockClear(); unsubscribe = subscribeToToasts(notifications); });
afterEach(() => { unsubscribe(); cleanup(); vi.unstubAllGlobals(); });
it('shows the manager path and saves an updated path', async () => {
  const fetcher = vi.fn(async (_url: string, init: RequestInit = {}) => new Response(JSON.stringify({ path: init.method === 'PATCH' ? '/test-updated-entry' : '/test-initial-entry' }), { headers: { 'Content-Type': 'application/json' } }));
  vi.stubGlobal('fetch', fetcher);
  render(<CRMEntrySettings csrfToken="test-csrf" />);
  const input = await screen.findByRole('textbox');
  fireEvent.change(input, { target: { value: '/test-updated-entry' } });
  fireEvent.click(screen.getByRole('button', { name: 'ذخیره مسیر ورودی' }));
  await waitFor(() => expect((input as HTMLInputElement).value).toBe('/test-updated-entry'));
  await waitFor(() => expect(notifications).toHaveBeenCalledWith({type:'success',message:'مسیر ورودی ذخیره شد. کاربران دیگر باید از مسیر تازه وارد شوند.'}));
  expect(screen.queryByText('مسیر ورودی ذخیره شد. کاربران دیگر باید از مسیر تازه وارد شوند.')).toBeNull();
  expect(fetcher.mock.calls.some(([, init]) => init.method === 'PATCH' && init.body === JSON.stringify({ path: '/test-updated-entry' }))).toBe(true);
});
it('does not show the entry path editor to an unauthorized account', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 403 })));
  const { container } = render(<CRMEntrySettings csrfToken="test" />);
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  expect(container.textContent).toBe('');
});

it('toasts a failed security save and preserves the edited path', async () => {
 vi.stubGlobal('fetch', vi.fn(async (_url: unknown, init: RequestInit = {}) => new Response(JSON.stringify(init.method === 'PATCH' ? {detail:'ذخیره مسیر ناموفق بود'} : {path:'/test-entry'}), {status:init.method === 'PATCH' ? 400 : 200,headers:{'Content-Type':'application/json'}})));
 render(<CRMEntrySettings csrfToken="test" />);
 const input = await screen.findByRole('textbox');
 fireEvent.change(input, {target:{value:'/test-edited'}});
 fireEvent.click(screen.getByRole('button', {name:'ذخیره مسیر ورودی'}));
 await waitFor(() => expect(notifications).toHaveBeenCalledWith({type:'error',message:'ذخیره مسیر ناموفق بود'}));
 expect((input as HTMLInputElement).value).toBe('/test-edited');
 expect(screen.queryByText('ذخیره مسیر ناموفق بود')).toBeNull();
});
