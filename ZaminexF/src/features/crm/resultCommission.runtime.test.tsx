import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import {cleanup, fireEvent, screen, within, waitFor} from '@testing-library/react';
import { Finance } from './pages/FinancePage';
import { PermissionProvider } from '../../shared/lib/permissions';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('shows a blank manual amount for a successful result and submits it without calculating', async () => {
  window.history.replaceState({}, '', '/app/crm/finance/?contract=-12');
  const claim = { id: 31, status: 'PENDING', status_label: 'در انتظار ثبت', calculated_amount: '0', adjustment_amount: '0', final_amount: '0', received_amount: '0', remaining_amount: '0', shares_total: '0', due_at: null, policy_version: null, calculation_snapshot: { manual_pending: true, calculation_mode: 'AGREED' }, debtor_contact: null, shares: [], payments: [] };
  const contract = { id: -12, contract_number: 'نتیجه موفق ۱۲', status: 'FINALIZED', deal_type: 'فروش', title: 'عرضه آزمایشی', deal_value: '', claims_count: 1, claimed: '0', received: '0', remaining: '0', shares_total: '0', shares_paid: '0', finalized_at: null };
  const totals = { claimed: '0', received: '0', outstanding: '0' };
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const body = url.includes('/overview/') ? { contracts: [contract], totals, claim_count: 1, payment_count: 0 } : url.includes('/contracts/-12/') ? { contract, totals, claims: [claim], payments: [], policies: [], debtor_options: [{ contact: 5, role: '', label: 'پرداخت‌کننده آزمایشی' }], can_manage: true } : {};
    return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<PermissionProvider permissions={['finance.manage']}><Finance csrfToken="test" /></PermissionProvider>);
  expect(await screen.findByText('در انتظار ثبت دستی')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'ثبت مبلغ کمیسیون' }));
  const dialog = screen.getByRole('dialog', { name: 'دریافت و پرداخت کمیسیون' });
  const amount = within(dialog).getByRole('textbox', { name: 'مبلغ دستی کمیسیون' }) as HTMLInputElement;
  expect(amount.value).toBe('');
  expect(within(dialog).queryByText('محاسبه با سیاست')).toBeNull();
  fireEvent.change(dialog.querySelector('select[aria-label="پرداخت‌کننده کمیسیون"]')!, { target: { value: '5' } });
  fireEvent.change(amount, { target: { value: '150000' } });
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'توضیح مبلغ کمیسیون' }), { target: { value: 'کمیسیون آزمایشی' } });
  expect((within(dialog).getByRole('button', { name: 'ثبت مبلغ کمیسیون' }) as HTMLButtonElement).disabled).toBe(false);
  fireEvent.click(within(dialog).getByRole('button', { name: 'ثبت مبلغ کمیسیون' }));
  await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/commissions/31/complete_manual/'))).toBe(true));
});
