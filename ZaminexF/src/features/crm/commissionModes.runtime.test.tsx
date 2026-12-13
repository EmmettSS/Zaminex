import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import {cleanup, fireEvent, screen, waitFor} from '@testing-library/react';
import { Finance } from './pages/FinancePage';
import { PermissionProvider } from '../../shared/lib/permissions';
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
const policies = [
  { id: 3, name: 'سیاست اول', version_number: 1, status: 'PUBLISHED', calculation_method: 'PERCENT', parameters: { percent: '1', min_amount: '10000000', role_shares: [{ role: 'AGENT', percent: '40' }] } },
  { id: 4, name: 'سیاست دوم', version_number: 2, status: 'PUBLISHED', calculation_method: 'PERCENT', parameters: { percent: '2', role_shares: [{ role: 'AGENT', percent: '30' }] } },
];
function setup(hasClaim = false, received = '0') {
  window.history.replaceState({}, '', '/app/crm/finance/?contract=9');
  let cancelled = false;
  const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/cancel/')) { cancelled = true; return json({ status: 'CANCELLED' }); }
    if (url.includes('/create_from_contract/')) return json({ id: 7 });
    if (url.includes('/finance/overview/')) return json({ contracts: [], totals: { claimed: '0', received: '0', outstanding: '0' } });
    if (url.includes('/options/')) return json({ roles: [{ code: 'AGENT', name: 'کارشناس' }], beneficiaries: [{ id: 1, name: 'کارشناس آزمایشی', roles: ['AGENT'] }] });
    if (url.includes('/finance/contracts/9/')) return json({
      contract: { id: 9, contract_number: 'CT-9', status: 'FINALIZED', deal_value: '1000000', title: 'آزمایشی', deal_type: 'فروش' },
      policies, policy_previews: [{ policy_version: 3, amount: '10000000', company_net_amount: '6000000' }, { policy_version: 4, amount: '20000', company_net_amount: '14000' }],
      claims: hasClaim ? [{ id: 6, debtor_contact: 5, status: cancelled ? 'CANCELLED' : 'PENDING', status_label: '', calculated_amount: '10000', final_amount: '10000', received_amount: received, remaining_amount: cancelled ? '0' : '10000', shares_total: '0', shares: [], calculation_snapshot: {}, payments: [] }] : [],
      payments: [], debtor_options: [{ contact: 5, role: 'BUYER', label: 'خریدار آزمایشی' }], totals: { claimed: cancelled ? '0' : '10000', received }, can_manage: true,
    });
    return json({ results: [], method: init?.method });
  });
  vi.stubGlobal('fetch', fetcher);
  render(<PermissionProvider permissions={['finance.view', 'finance.manage']}><Finance csrfToken="test" /></PermissionProvider>);
  return fetcher;
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('selects an older published policy and uses only its percentages with a manual total', async () => {
  const fetcher = setup();
  fireEvent.click(await screen.findByRole('button', { name: 'ساخت مطالبه کمیسیون' }));
  fireEvent.change(document.querySelector('select[aria-label="سیاست کمیسیون"]')!, { target: { value: '3' } });
  expect(screen.getByText(/کف: ۱۰٬۰۰۰٬۰۰۰ تومان/)).toBeTruthy();
  fireEvent.change(document.querySelector('select[aria-label="روش ثبت مطالبه"]')!, { target: { value: 'AGREED' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'مبلغ توافقی کمیسیون' }), { target: { value: '۲۰۰۰۰۰' } });
  fireEvent.change(screen.getByLabelText('شرح توافق'), { target: { value: 'توافق آزمایشی' } });
  fireEvent.change(document.querySelector('select[aria-label="طرف قرارداد بدهکار"]')!, { target: { value: '5' } });
  fireEvent.click(screen.getByRole('button', { name: 'انتخاب ذی‌نفع‌های کارشناس' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'کارشناس آزمایشی' }));
  fireEvent.click(screen.getByRole('button', { name: 'ساخت مطالبه' }));
  await waitFor(() => expect(fetcher.mock.calls.some(([url]) => String(url).includes('/create_from_contract/'))).toBe(true));
  const request = fetcher.mock.calls.find(([url]) => String(url).includes('/create_from_contract/'))!;
  expect(JSON.parse(request[1]!.body as string)).toMatchObject({ policy_version: 3, calculation_mode: 'AGREED', agreed_amount: '200000', agreement_reason: 'توافق آزمایشی', beneficiaries: [{ role: 'AGENT', user: 1 }] });
});
it('cancels from a reasoned modal, keeps its row and offers a replacement', async () => {
  const fetcher = setup(true);
  fireEvent.click(await screen.findByRole('button', { name: 'لغو مطالبه' }));
  expect(screen.queryByRole('button', { name: 'چاپ فاکتور' })).toBeNull();
  expect(screen.getByRole('dialog', { name: 'لغو مطالبه کمیسیون' })).toBeTruthy();
  expect((screen.getByRole('button', { name: 'تأیید لغو مطالبه' }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('دلیل لغو'), { target: { value: 'ثبت اشتباه آزمایشی' } });
  fireEvent.click(screen.getByRole('button', { name: 'تأیید لغو مطالبه' }));
  expect(await screen.findByText('لغوشده')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'لغو مطالبه' })).toBeNull();
  expect(screen.getByRole('button', { name: 'ساخت مطالبه کمیسیون' })).toBeTruthy();
  const request = fetcher.mock.calls.find(([url]) => String(url).includes('/cancel/'))!;
  expect(JSON.parse(request[1]!.body as string)).toEqual({ reason: 'ثبت اشتباه آزمایشی' });
});
it('does not offer cancellation when there is collection', async () => {
  setup(true, '1000');
  await screen.findByRole('button', { name: 'دریافت و پرداخت' });
  expect(screen.getByRole('button', { name: 'چاپ فاکتور' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'لغو مطالبه' })).toBeNull();
});
