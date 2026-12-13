import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {cleanup, fireEvent, screen, waitFor, within} from '@testing-library/react';
import { useState } from "react";
import { Finance } from "./pages/FinancePage";
import { PermissionProvider } from "../../shared/lib/permissions";
import { CommissionBeneficiaries, type RoleSelection } from "./components/CommissionBeneficiaries";

const options = {
  roles: [{ code: 'AGENT', name: 'کارشناس' }],
  beneficiaries: Array.from({ length: 10 }, (_, index) => ({ id: index + 1, name: `کارشناس آزمایشی ${index + 1}`, roles: ['AGENT'] })),
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('collective commission policies', () => {
  it('selects ten experts without changing or dividing the collective 40 percent', () => {
    function Harness() {
      const [selection, setSelection] = useState<RoleSelection>({});
      return <CommissionBeneficiaries rules={[{ role: 'AGENT', percent: '40' }]} options={options} selection={selection} onChange={setSelection} amount="1000000" />;
    }
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'انتخاب ذی‌نفع‌های کارشناس' }));
    for (const checkbox of screen.getAllByRole('checkbox')) fireEvent.click(checkbox);
    expect(screen.getAllByRole('checkbox').every((box) => (box as HTMLInputElement).checked)).toBe(true);
    expect(screen.getByRole("group", { name: "کارشناس" }).textContent).toContain("۴۰٪از کمیسیون۴۰۰٬۰۰۰ تومان");
    expect(screen.queryByText(/۴۰٬۰۰۰ تومان/)).toBeNull();
    expect(screen.getByText(/تقسیم داخلی بین افراد در این سامانه ثبت نمی‌شود/)).toBeTruthy();
  });

  it('searches without losing earlier choices, reopens with selections and removes one person', () => {
    function Harness() {
      const [selection, setSelection] = useState<RoleSelection>({});
      return <CommissionBeneficiaries rules={[{ role: 'AGENT', percent: '40' }]} options={options} selection={selection} onChange={setSelection} />;
    }
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'انتخاب ذی‌نفع‌های کارشناس' });
    fireEvent.click(trigger);
    const search = screen.getByRole('searchbox', { name: 'جست‌وجوی ذی‌نفع‌های کارشناس' });
    fireEvent.change(search, { target: { value: 'کارشناس آزمایشی 1' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'کارشناس آزمایشی 1' }));
    fireEvent.change(search, { target: { value: 'کارشناس آزمایشی 2' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'کارشناس آزمایشی 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'پاک‌کردن جست‌وجوی ذی‌نفع‌ها' }));
    expect((search as HTMLInputElement).value).toBe('');
    expect((screen.getByRole('checkbox', { name: 'کارشناس آزمایشی 1' }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('checkbox', { name: 'کارشناس آزمایشی 2' }) as HTMLInputElement).checked).toBe(true);
    fireEvent.keyDown(search, { key: 'Escape' });
    fireEvent.click(trigger);
    expect((screen.getByRole('checkbox', { name: 'کارشناس آزمایشی 1' }) as HTMLInputElement).checked).toBe(true);
    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'حذف کارشناس آزمایشی 1 از کارشناس' }));
    expect(screen.queryByRole('button', { name: 'حذف کارشناس آزمایشی 1 از کارشناس' })).toBeNull();
    expect(screen.getByRole('button', { name: 'حذف کارشناس آزمایشی 2 از کارشناس' })).toBeTruthy();
  });

  it('opens global policies without any selected or finalized contract', async () => {
    window.history.replaceState({}, '', '/app/crm/finance/?view=policies');
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/options/')) return json(options);
      if (url.includes('/deal-types/')) return json({ results: [{ id: 8, display_name: 'فروش' }] });
      return json({ results: [] });
    });
    vi.stubGlobal('fetch', fetcher);
    render(<PermissionProvider permissions={['finance.view', 'finance.policy']}><Finance csrfToken="test" /></PermissionProvider>);
    expect(await screen.findByText('تعریف سیاست یا نسخه جدید')).toBeTruthy();
    expect(screen.queryByText('قراردادی انتخاب نشده')).toBeNull();
    expect(fetcher.mock.calls.some(([url]) => String(url).includes('/finance/contracts/'))).toBe(false);
    fireEvent.change(screen.getByLabelText('نام سیاست'), { target: { value: 'آزمایشی' } });
    fireEvent.click(screen.getByRole('button', { name: 'افزودن نقش ذی‌نفع' }));
    fireEvent.change(document.querySelector('select[aria-label="نوع معامله سیاست"]')!, { target: { value: '8' } });
    fireEvent.change(screen.getByLabelText('نرخ کمیسیون'), { target: { value: '10' } });
    fireEvent.change(document.querySelector('select[aria-label="نقش سهم 1"]')!, { target: { value: 'AGENT' } });
    fireEvent.change(screen.getByLabelText('درصد سهم 1'), { target: { value: '40' } });
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره پیش‌نویس سیاست' }));
    await waitFor(() => expect((fetcher.mock.calls as unknown[][]).some((call) => (call[1] as RequestInit | undefined)?.method === 'POST')).toBe(true));
    const call = (fetcher.mock.calls as unknown[][]).find((call) => (call[1] as RequestInit | undefined)?.method === 'POST')!;
    const body = JSON.parse((call[1] as RequestInit).body as string);
    expect(body.deal_type).toBe(8);
    expect(body.parameters).toEqual({ percent: '10', role_shares: [{ role: 'AGENT', percent: '40' }] });
  });

  it('does not render zero balances or empty-contract messages when access fails', async () => {
    window.history.replaceState({}, '', '/app/crm/finance/');
    vi.stubGlobal('fetch', vi.fn(async () => json({ detail: 'شما به بخش مالی دسترسی ندارید.' }, 403)));
    render(<PermissionProvider permissions={[]}><Finance csrfToken="test" /></PermissionProvider>);
    await screen.findAllByText('شما به بخش مالی دسترسی ندارید.');
    expect(screen.queryByText('۰ تومان')).toBeNull();
    expect(screen.queryByText('قراردادی یافت نشد')).toBeNull();
  });

  it.each([true, false])('creates through a modal with existing claims=%s and keeps collective shares', async (hasClaims) => {
    let failCreate = true;
    window.history.replaceState({}, '', '/app/crm/finance/?contract=9');
    const policy = { id: 3, name: 'سیاست جاری', version_number: 2, status: 'PUBLISHED', calculation_method: 'PERCENT', parameters: { percent: '10', role_shares: [{ role: 'AGENT', percent: '40' }] } };
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/finance/overview/')) return json({ contracts: [], totals: { claimed: '100000', received: '0', shares_paid: '0', outstanding: '100000' } });
      if (url.includes('/options/')) return json(options);
      if (url.includes('/finance/contracts/9/')) return json({
        contract: { id: 9, contract_number: 'CT-9', status: 'FINALIZED', deal_value: '1000000', deal_type: 'فروش', title: 'آزمایشی' },
        policies: [policy], claims: hasClaims ? [{ id: 1, debtor_contact: 5, status: 'APPROVED', status_label: 'تأییدشده', calculated_amount: '100000', final_amount: '100000', received_amount: '0', remaining_amount: '0', shares_total: '0', shares: [], calculation_snapshot: {}, payments: [] }] : [], payments: [],
        debtor_options: [{ contact: 5, label: 'خریدار', role: 'BUYER' }, { contact: 6, label: 'مالک', role: 'SELLER' }], totals: { claimed: '100000', received: '0' }, can_manage: true,
        policy_preview: { policy_version: 3, amount: '100000', shares_total: '40000', company_net_amount: '60000' },
      });
      if (url.includes('/create_from_contract/') && failCreate) { failCreate = false; return json({ detail: 'خطای آزمایشی ثبت مطالبه' }, 400); }
      return json({ id: 2 });
    });
    vi.stubGlobal('fetch', fetcher);
    render(<PermissionProvider permissions={['finance.view', 'finance.manage']}><Finance csrfToken="test" /></PermissionProvider>);
    const opener = await screen.findByRole('button', { name: 'ساخت مطالبه کمیسیون' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.querySelector('select[aria-label="طرف قرارداد بدهکار"]')).toBeNull();
    fireEvent.click(opener);
    expect(await screen.findByRole('dialog', { name: 'ساخت مطالبه کمیسیون' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'انصراف' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(opener);
    expect((document.querySelector('select[aria-label="طرف قرارداد بدهکار"]') as HTMLSelectElement).value).toBe('');
    fireEvent.change(document.querySelector('select[aria-label="طرف قرارداد بدهکار"]')!, { target: { value: '6' } });
    fireEvent.click(screen.getByRole('button', { name: 'انتخاب ذی‌نفع‌های کارشناس' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'کارشناس آزمایشی 1' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'کارشناس آزمایشی 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'ساخت مطالبه' }));
    const dialog = screen.getByRole('dialog', { name: 'ساخت مطالبه کمیسیون' });
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(within(dialog).queryByRole('alert')).toBeNull();
    expect((document.querySelector('select[aria-label="طرف قرارداد بدهکار"]') as HTMLSelectElement).value).toBe('6');
    expect(within(dialog).getByRole('button', { name: 'حذف کارشناس آزمایشی 1 از کارشناس' })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'ساخت مطالبه' }));
    await waitFor(() => expect(fetcher.mock.calls.filter(([url]) => String(url).includes('/create_from_contract/'))).toHaveLength(2));
    const call = fetcher.mock.calls.find(([url]) => String(url).includes('/create_from_contract/'))!;
    const body = JSON.parse(((call as unknown[])[1] as RequestInit).body as string);
    expect(body.debtor_contact).toBe(6);
    expect(body.policy_version).toBe(3);
    expect(body.beneficiaries).toEqual([{ role: 'AGENT', user: 1 }, { role: 'AGENT', user: 2 }]);
    expect(body.shares).toBeUndefined();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'ساخت مطالبه کمیسیون' })).toBeNull());
  });
  it('formats policy floor, ceiling and fixed amount with grouping and Persian words', async () => {
    window.history.replaceState({}, '', '/app/crm/finance/?view=policies');
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => String(input).includes('/options/') ? json(options) : json({ results: [] })));
    render(<PermissionProvider permissions={['finance.view', 'finance.policy']}><Finance csrfToken="test" /></PermissionProvider>);
    await screen.findByText('تعریف سیاست یا نسخه جدید');
    for (const label of ['کف کمیسیون', 'سقف کمیسیون']) {
      const input = screen.getByRole('textbox', { name: label }) as HTMLInputElement;
      fireEvent.change(input, { target: { value: '۱۲۳۴۵۶۷' } });
      expect(input.value).toBe('1,234,567');
    }
    fireEvent.change(document.querySelector('select[aria-label="روش محاسبه کمیسیون"]')!, { target: { value: 'FLAT' } });
    const amount = screen.getByRole('textbox', { name: 'مبلغ ثابت کمیسیون' }) as HTMLInputElement;
    fireEvent.change(amount, { target: { value: '۱۲۳۴۵۶۷' } });
    expect(amount.value).toBe('1,234,567');
    expect(screen.getAllByText('یک میلیون و دویست و سی و چهار هزار و پانصد و شصت و هفت تومان')).toHaveLength(3);
  });

});
