// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ConsultantsPage } from './ConsultantsPage';
vi.mock('../../../shared/lib/permissions', () => ({ usePermissions: () => ({ can: () => true }), userRoleLabel: (role: string) => role }));
vi.mock('../../../shared/components/ui/AIAnalysis', () => ({ AIAnalysis: () => <div>AI report</div> }));
vi.mock('../components/ConsultantAnalyticsSection', () => ({ ConsultantAnalyticsSection: () => <div>Performance report</div> }));
vi.mock('../../../shared/components/AdminPasswordChangeModal', () => ({ AdminPasswordChangeModal: () => null }));
afterEach(cleanup);
for (const role of ['AGENT', 'RANGE_MANAGER', 'INTERNAL_MANAGER', 'FINANCE', 'GENERAL_MANAGER']) {
  it(`shows analysis only for eligible selected staff: ${role}`, async () => {
    render(<ConsultantsPage navigate={vi.fn()} consultants={[{id: 17, full_name: 'آزمایشی', is_active: true, user: {id: 30, role}}]} loading={false} error={null} onToggleActive={vi.fn()} onDelete={vi.fn()} onEdit={vi.fn()} csrfToken="test" />);
    await screen.findByText('اطلاعات تماس و شعبه');
    expect(screen.getByText('فضای کارمندان')).toBeTruthy();
    expect(Boolean(screen.queryByText('AI report'))).toBe(role !== 'GENERAL_MANAGER');
    expect(screen.queryByText('Performance report')).toBeTruthy();
    expect(screen.queryByText('شاخص‌های عملکرد')).toBeTruthy();
  });
}

it('removes only AI when switching from finance to a general manager', async () => {
  render(<ConsultantsPage navigate={vi.fn()} consultants={[
    {id: 17, full_name: 'مالی آزمایشی', is_active: true, user: {id: 30, role: 'FINANCE'}},
    {id: 18, full_name: 'مدیرکل آزمایشی', is_active: true, user: {id: 31, role: 'GENERAL_MANAGER'}},
  ]} loading={false} error={null} onToggleActive={vi.fn()} onDelete={vi.fn()} onEdit={vi.fn()} csrfToken="test" />);
  await screen.findByText('AI report');
  fireEvent.click(screen.getByText('مدیرکل آزمایشی'));
  expect(screen.queryByText('AI report')).toBeNull();
  expect(screen.queryByText('Performance report')).toBeTruthy();
  expect(screen.queryByText('شاخص‌های عملکرد')).toBeTruthy();
});
