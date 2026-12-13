// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import {render, cleanup, fireEvent, screen, waitFor} from '@testing-library/react';
import { CommissionReceipt } from './components/CommissionReceipt';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); document.querySelectorAll('iframe[data-crm-print]').forEach((node) => node.remove()); });
it('prints an A5 receipt with actual receipt data, safe payer text and company letterhead', async () => {
  const payer = '<img src=x onerror=alert(1)> پرداخت‌کننده آزمایشی';
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => new Response(JSON.stringify(String(input).includes('/receipt/') ? {
    commission: 8, receipt_number: 'CR-8', contract_number: 'ZF-1139', payer_name: payer,
    amount: '12000', issued_at: '2026-11-08T12:00:00Z',
    payments: [{ id: 10, amount: '12000', paid_at: '2026-11-08T10:00:00Z', method: 'کارت آزمایشی', reference_number: 'REF-10' }],
  } : { companyName: 'مجموعه آزمایشی', address: 'نشانی آزمایشی' }), { headers: { 'Content-Type': 'application/json' } })));
  const print = vi.fn();
  const create = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation(((tag: string, options?: ElementCreationOptions) => {
    const node = create(tag, options);
    if (tag === 'iframe') queueMicrotask(() => {
      const target = (node as HTMLIFrameElement).contentWindow!;
      Object.defineProperty(target, 'print', { value: print, configurable: true });
      Object.defineProperty(target, 'focus', { value: vi.fn(), configurable: true });
    });
    return node;
  }) as typeof document.createElement);
  render(<CommissionReceipt claimId={8} csrfToken="test" onClose={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: 'چاپ A5' }));
  await waitFor(() => expect(print).toHaveBeenCalledOnce());
  const doc = document.querySelector<HTMLIFrameElement>('iframe[data-crm-print]')!.contentDocument!;
  expect(doc.head.textContent).toContain('@page{size:A5 portrait;margin:10mm');
  expect(doc.body.textContent).toContain('۱۲٬۰۰۰ تومان');
  expect(doc.body.textContent).toContain(payer);
  expect(doc.body.textContent).toContain('بابت کمیسیون قرارداد شمارهٔ ZF-1139 دریافت گردید');
  expect(doc.body.textContent).toContain('مجموعه آزمایشی');
  expect(doc.querySelector('img')).toBeNull();
  expect(doc.querySelector('button')).toBeNull();
  expect(doc.querySelectorAll('h1')).toHaveLength(1);
  expect(doc.querySelector('[data-print-hidden]')).toBeNull();
});
it('does not offer print when the authorized receipt endpoint rejects it', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ detail: 'دریافت برگشت خورده است.' }), { status: 400, headers: { 'Content-Type': 'application/json' } })));
  render(<CommissionReceipt claimId={8} csrfToken="test" onClose={vi.fn()} />);
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'چاپ A5' })).toBeNull();
});
