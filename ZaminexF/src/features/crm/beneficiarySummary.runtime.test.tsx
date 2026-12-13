// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import {render, cleanup, fireEvent, screen, waitFor} from '@testing-library/react';
import { PendingCommissionBeneficiaries } from './components/CommissionBeneficiaries';
import { WorkspaceDialog } from '../../shared/components/WorkspaceDialog';
import type { FinanceClaim } from './lib/financeDomain';
const options = { roles: [{ code: 'AGENT', name: 'کارشناس' }], beneficiaries: [
  { id: 1, name: 'کارشناس اول', roles: ['AGENT'] }, { id: 2, name: 'کارشناس دوم', roles: ['AGENT'] },
] };
const claim: FinanceClaim = {
  id: 6, status: 'PENDING', status_label: '', calculated_amount: '1000', adjustment_amount: '0',
  final_amount: '1000', received_amount: '0', remaining_amount: '1000', shares_total: '400', due_at: null,
  policy_version: 1, debtor_contact: 3, payments: [],
  calculation_snapshot: { parameters: { role_shares: [{ role: 'AGENT', percent: '40' }] } },
  shares: [{ id: 1, beneficiary_type: 'ROLE', beneficiary_role: 'AGENT', beneficiary_user: null,
    beneficiary_name: 'کارشناس', beneficiary_members: [{ id: 1, name: 'کارشناس اول' }],
    share_percent: '40', amount: '400', paid_amount: '0', remaining_amount: '400', status: 'PENDING', status_label: '' }],
};
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('shows names first, opens editing explicitly and discards cancelled changes', () => {
  render(<WorkspaceDialog title="مدیریت مطالبه" onClose={vi.fn()}><PendingCommissionBeneficiaries claim={claim} options={options} csrfToken="test" onSaved={vi.fn()} /></WorkspaceDialog>);
  expect(screen.getByText('کارشناس اول')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'انتخاب ذی‌نفع‌های کارشناس' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'ویرایش ذی‌نفع‌ها' }));
  expect(screen.getByRole('dialog', { name: 'ویرایش ذی‌نفع‌ها' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'انتخاب ذی‌نفع‌های کارشناس' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'کارشناس دوم' }));
  fireEvent.click(screen.getByRole('button', { name: 'انصراف از ویرایش' }));
  expect(screen.queryByText('کارشناس دوم')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'ویرایش ذی‌نفع‌ها' }));
  fireEvent.click(screen.getByRole('button', { name: 'انتخاب ذی‌نفع‌های کارشناس' }));
  expect((screen.getByRole('checkbox', { name: 'کارشناس دوم' }) as HTMLInputElement).checked).toBe(false);
  fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Escape' });
  fireEvent.click(screen.getByRole('button', { name: 'بستن' }));
  expect(screen.queryByRole('dialog', { name: 'ویرایش ذی‌نفع‌ها' })).toBeNull();
  expect(screen.getByRole('dialog', { name: 'مدیریت مطالبه' })).toBeTruthy();
});
it('keeps the editor on failure and collapses only after a successful save', async () => {
  let fail = true;
  const fetcher = vi.fn(async () => new Response(JSON.stringify(fail ? { detail: 'خطای آزمایشی ذخیره' } : {}), { status: fail ? 400 : 200, headers: { 'Content-Type': 'application/json' } }));
  vi.stubGlobal('fetch', fetcher);
  const saved = vi.fn();
  render(<PendingCommissionBeneficiaries claim={claim} options={options} csrfToken="test" onSaved={saved} />);
  fireEvent.click(screen.getByRole('button', { name: 'ویرایش ذی‌نفع‌ها' }));
  fireEvent.click(screen.getByRole('button', { name: 'ذخیره ذی‌نفع‌ها' }));
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(saved).not.toHaveBeenCalled();
  fail = false;
  fireEvent.click(screen.getByRole('button', { name: 'ذخیره ذی‌نفع‌ها' }));
  await waitFor(() => expect(saved).toHaveBeenCalledOnce());
  expect(screen.queryByRole('button', { name: 'انتخاب ذی‌نفع‌های کارشناس' })).toBeNull();
  expect(screen.getByRole('button', { name: 'ویرایش ذی‌نفع‌ها' })).toBeTruthy();
});
it('submits selected users from the nested claim dialog and preserves the parent dialog', async () => {
  const fetcher = vi.fn(async () => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }));
  vi.stubGlobal('fetch', fetcher);
  const saved = vi.fn();
  const closeClaim = vi.fn();
  render(<WorkspaceDialog title="مدیریت مطالبه" onClose={closeClaim}><PendingCommissionBeneficiaries claim={claim} options={options} csrfToken="test" onSaved={saved} /></WorkspaceDialog>);
  fireEvent.click(screen.getByRole('button', { name: 'ویرایش ذی‌نفع‌ها' }));
  fireEvent.click(screen.getByRole('button', { name: 'انتخاب ذی‌نفع‌های کارشناس' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'کارشناس دوم' }));
  fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Escape' });
  fireEvent.click(screen.getByRole('button', { name: 'ذخیره ذی‌نفع‌ها' }));
  await waitFor(() => expect(saved).toHaveBeenCalledOnce());
  expect(fetcher).toHaveBeenCalledOnce();
  const [url, request] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe('/crm/api/commissions/6/set_beneficiaries/');
  expect(JSON.parse(String(request.body))).toEqual({ beneficiaries: [{ role: 'AGENT', user: 1 }, { role: 'AGENT', user: 2 }] });
  expect(screen.queryByRole('dialog', { name: 'ویرایش ذی‌نفع‌ها' })).toBeNull();
  expect(screen.getByRole('dialog', { name: 'مدیریت مطالبه' })).toBeTruthy();
  expect(closeClaim).not.toHaveBeenCalled();
});
