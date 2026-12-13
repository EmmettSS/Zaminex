import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import {cleanup, fireEvent, screen, waitFor} from '@testing-library/react';
import { PermissionProvider } from '../../shared/lib/permissions';
import { InquiryShareLink } from './components/InquiryShareLink';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('creates and revokes a five-day request link with CSRF and idempotency', async () => {
  const fetcher = vi.fn(async (_url: string, init: RequestInit = {}) => new Response(JSON.stringify(init.method === 'POST' ? { url: '/offers/test-only/', expires_at: '2026-11-13T12:00:00Z', count: 2 } : { url: null }), { headers: { 'Content-Type': 'application/json' } }));
  vi.stubGlobal('fetch', fetcher);
  render(<PermissionProvider permissions={["inquiry.share"]}><InquiryShareLink inquiryId={42} preferenceId={11} csrfToken="test-csrf" /></PermissionProvider>);
  await waitFor(() => expect(fetcher).toHaveBeenCalled());
  fireEvent.click(screen.getByRole('button', { name: 'ساخت لینک اختصاصی' }));
  const input = await screen.findByRole('textbox', { name: 'آدرس قابل ارسال' });
  expect((input as HTMLInputElement).value).toContain('/offers/test-only/');
  const call = fetcher.mock.calls.find(([, init]) => init.method === 'POST')!;
  expect(call[0]).toBe('/crm/api/inquiries/42/share-link/?preference=11');
  expect(new Headers(call[1].headers).get('Idempotency-Key')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'غیرفعال‌کردن لینک' }));
  await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
  expect(fetcher.mock.calls.some(([, init]) => init.method === 'DELETE')).toBe(true);
});

it('does not expose or fetch links with only introduction permission', () => {
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  render(<PermissionProvider permissions={['introduction.manage',"introduction.view"]}><InquiryShareLink inquiryId={42} preferenceId={11} csrfToken="test" /></PermissionProvider>);
  expect(screen.queryByRole('button', { name: 'ساخت لینک اختصاصی' })).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
});
it('allows sharing independently of introduction creation permission', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ url: null }))));
  render(<PermissionProvider permissions={['inquiry.share']}><InquiryShareLink inquiryId={42} preferenceId={11} csrfToken="test" /></PermissionProvider>);
  expect(await screen.findByRole('button', { name: 'ساخت لینک اختصاصی' })).toBeTruthy();
});

it('displays and copies the configured absolute customer link unchanged', async () => {
  const customerUrl = 'https://customer.example/offers/test-only/';
  const writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ url: customerUrl, expires_at: '2026-11-25T12:00:00Z', count: 1 }))));
  render(<PermissionProvider permissions={['inquiry.share']}><InquiryShareLink inquiryId={42} preferenceId={11} csrfToken="test" /></PermissionProvider>);
  const input = await screen.findByRole('textbox', { name: 'آدرس قابل ارسال' });
  expect((input as HTMLInputElement).value).toBe(customerUrl);
  fireEvent.click(screen.getByRole('button', { name: 'کپی لینک' }));
  await waitFor(() => expect(writeText).toHaveBeenCalledWith(customerUrl));
});
