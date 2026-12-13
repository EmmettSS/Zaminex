// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StaffActivitySection } from './StaffActivitySection';
const { fetchApi } = vi.hoisted(() => ({ fetchApi: vi.fn() }));
vi.mock('../../../shared/lib/apiClient', () => ({ apiFetch: fetchApi, readJson: (r: any) => r.json() }));
vi.mock('../../../shared/lib/useErrorState', () => ({ useErrorState: React.useState }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });
const response = (results: any[] = [], count = results.length) => ({ ok: true, json: async () => ({ results, count }) });
const row = { id: 1, createdAt: '2026-11-30T09:00:00Z', actor: 'مدیر آزمایشی', actionLabel: 'تغییر پروفایل', targetLabel: 'کارشناس', description: 'نام تغییر کرد', changes: [{ label: 'نام', old: 'قبل', new: 'بعد' }] };
it('shows dated actor and before/after details in a semantic table', async () => {
 fetchApi.mockResolvedValue(response([row]));
 render(<StaffActivitySection consultantId={17} csrfToken="test" />);
 await screen.findByRole('table', { name: 'سوابق فعالیت کارمند' });
 expect(screen.getByText('مدیر آزمایشی')).toBeTruthy();
 expect(screen.getByText('قبل')).toBeTruthy();
 expect(screen.getByText('بعد')).toBeTruthy();
 expect(fetchApi.mock.calls[0][0]).toContain('/accounts/staff/17/activity/');
 expect(fetchApi.mock.calls[0][0]).not.toContain('days=');
});
it('supports older pages and empty results', async () => {
 fetchApi.mockResolvedValueOnce(response([row], 26)).mockResolvedValue(response([]));
 render(<StaffActivitySection consultantId={17} />);
 await screen.findByText('نام تغییر کرد');
 fireEvent.click(screen.getByRole('button', { name: 'صفحه بعد سوابق' }));
 await screen.findByText('سابقه‌ای ثبت نشده است');
 expect(fetchApi.mock.calls[1][0]).toContain('page=2');
});
it('clears previous rows while switching staff and ignores late responses', async () => {
 let finish: (v: any) => void = () => {};
 fetchApi.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValue(response([]));
 const view = render(<StaffActivitySection consultantId={17} />);
 await waitFor(() => expect(fetchApi).toHaveBeenCalledTimes(1));
 const signal = fetchApi.mock.calls[0][1].signal;
 view.rerender(<StaffActivitySection consultantId={18} />);
 await screen.findByText('سابقه‌ای ثبت نشده است');
 expect(signal.aborted).toBe(true);
 finish(response([row]));
 await waitFor(() => expect(screen.queryByText('نام تغییر کرد')).toBeNull());
});
it('shows failure and retries without turning failure into an empty history', async () => {
 fetchApi.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(response([]));
 render(<StaffActivitySection consultantId={17} />);
 await screen.findByRole('alert');
 expect(screen.queryByText('سابقه‌ای ثبت نشده است')).toBeNull();
 fireEvent.click(screen.getByRole('button', { name: 'تلاش دوباره' }));
 await screen.findByText('سابقه‌ای ثبت نشده است');
});
