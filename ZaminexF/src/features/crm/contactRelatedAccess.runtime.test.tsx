// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import {render, cleanup, fireEvent, screen, within} from '@testing-library/react';
import { Contacts } from './pages/ContactsPage';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('shows office summaries without links and opens only authorized property, supply and case details', async () => {
  const navigate = vi.fn();
  const contact = { id: 35, full_name: 'مخاطب آزمایشی', phones: [], can_access_internal: false };
  const row = (id: number, code: string, can_view_detail: boolean) => ({ id, code, status: 'ACTIVE', assigned_to: 'مشاور آزمایشی', can_view_detail });
  vi.stubGlobal('fetch', vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url.includes('/related/')) return new Response(JSON.stringify({
      properties: [row(1, 'ملک-مجاز', true), row(2, 'ملک-محدود', false)],
      property_files: [row(3, 'عرضه-مجاز', true), row(4, 'عرضه-محدود', false)],
      property_cases: [row(5, 'پرونده-مجاز', true), row(6, 'پرونده-محدود', false)],
      inquiries: [row(7, 'درخواست-مجاز', true), row(8, 'درخواست-محدود', false)],
    }));
    return new Response(JSON.stringify({ results: [contact], next: null }));
  }));
  render(<Contacts csrfToken="" navigate={navigate} />);
  fireEvent.click(await screen.findByRole('button', { name: 'مشاهده جزئیات مخاطب آزمایشی' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'جزئیات مخاطب' }));
  await dialog.findByText('فایل‌های عرضه مرتبط');
  for (const [label, page, id] of [['ملک-مجاز', 'property-detail', 1], ['عرضه-مجاز', 'property-file-detail', 3], ['پرونده-مجاز', 'crm-property-cases', 5], ['درخواست-مجاز', 'crm-inquiries', 7]] as const) {
    fireEvent.click(dialog.getByRole('button', { name: new RegExp(label) }));
    expect(navigate).toHaveBeenLastCalledWith(page, id);
  }
  for (const code of ['ملک-محدود', 'عرضه-محدود', 'پرونده-محدود', 'درخواست-محدود']) {
    expect(dialog.getByText(new RegExp(code))).toBeTruthy();
    expect(dialog.queryByRole('button', { name: new RegExp(code) })).toBeNull();
  }
  expect(dialog.getAllByText('دسترسی محدود به جزئیات')).toHaveLength(4);
  expect(dialog.getAllByText(/مسئول: مشاور آزمایشی/)).toHaveLength(8);
});
