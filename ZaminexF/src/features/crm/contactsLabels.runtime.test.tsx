// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import {render, cleanup, fireEvent, screen, waitFor, within} from '@testing-library/react';
import { Contacts } from './pages/ContactsPage';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const person = { id: 42, full_name: 'مخاطب آزمایشی', duplicate_phone_ids: [43], phones: [{phone: '02112345678', is_primary: true}] };
function setup(policy: string | null) {
  let current = policy;
  vi.stubGlobal('fetch', vi.fn(async (input: unknown) => {
    if (String(input).includes('/phone_matches/')) return new Response('[]', {headers: current === null ? {} : {'X-Contact-Mobile-Unique': current}});
    if (String(input).includes('/related/')) return new Response('{}');
    return new Response(JSON.stringify({results: [person], next: null}));
  }));
  render(<Contacts csrfToken="" navigate={() => undefined}/>);
  return (value: string) => { current = value; };
}
it.each(['true', null])('hides shared-number promotion when uniqueness is on or unknown (%s)', async policy => {
  setup(policy);
  const table = await screen.findByRole('table');
  expect(within(table).queryByRole('columnheader', {name: /مشترک|تکراری/})).toBeNull();
  fireEvent.click(screen.getByRole('button', {name:'افزودن مخاطب'}));
  const dialog = await screen.findByRole('dialog', {name:'ثبت مخاطب جدید'});
  expect(within(dialog).getByLabelText('شماره موبایل یا تلفن ثابت')).toBeTruthy();
  expect(within(dialog).queryByText(/ادغام/)).toBeNull();
});
it('shows clear shared-number labels only when shared mobiles are allowed and refreshes on opening create', async () => {
  const setPolicy = setup('false');
  await screen.findByRole('columnheader', {name:'شماره تکراری با مخاطب دیگر'});
  fireEvent.click(screen.getByRole('button', {name:'افزودن مخاطب'}));
  await screen.findByText('شماره یکسان برای چند مخاطب قابل ثبت است؛ مخاطبان خودکار ادغام نمی‌شوند.');
  fireEvent.click(screen.getByRole('button', {name:'انصراف'}));
  setPolicy('true');
  fireEvent.click(screen.getByRole('button', {name:'افزودن مخاطب'}));
  await waitFor(() => expect(screen.queryByText(/شماره یکسان برای چند مخاطب/)).toBeNull());
  expect(screen.queryByRole('columnheader', {name:'شماره تکراری با مخاطب دیگر'})).toBeNull();
});
it('keeps factual warnings about existing shared landlines when mobile uniqueness is on', async () => {
  setup('true');
  fireEvent.click(await screen.findByRole('button', {name:'مشاهده جزئیات مخاطب آزمایشی'}));
  expect(await screen.findByText(/شماره تماس این مخاطب برای مخاطب دیگری نیز ثبت شده/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', {name:'ویرایش مخاطب'}));
  expect(screen.getByLabelText('شماره موبایل یا تلفن ثابت')).toBeTruthy();
});
