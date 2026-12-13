// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import {render, cleanup, fireEvent, screen, waitFor} from '@testing-library/react';
import { useContactChoice } from './components/ContactChoice';

function Harness() {
  const { chooseContact, choiceDialog } = useContactChoice('');
  const [result, setResult] = React.useState('');
  return <>{choiceDialog}<button onClick={async () => {
    const choice = await chooseContact('۰۹۱۲۳۴۵۶۷۸۹');
    setResult(choice === undefined ? 'cancelled' : choice === null ? 'new' : String(choice.id));
  }}>شروع</button><output>{result}</output></>;
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const existing = { id: 12, full_name: 'پدر آزمایشی', phones: [{ phone: '09123456789' }] };
function setup(matches = [existing]) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(matches), { status: 200, headers: {"X-Contact-Mobile-Unique":"false"} })));
  render(<Harness />);
  fireEvent.click(screen.getByText('شروع'));
}
it('asks before reusing a shared phone and lets the user choose the existing person', async () => {
  setup();
  fireEvent.click(await screen.findByRole('button', { name: /پدر آزمایشی/ }));
  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('12'));
});
it('allows a new distinct person with the same phone', async () => {
  setup();
  fireEvent.click(await screen.findByRole('button', { name: 'ثبت به‌عنوان مخاطب جدید' }));
  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('new'));
});
it('cancels without creating or selecting a person', async () => {
  setup();
  fireEvent.click(await screen.findByRole('button', { name: 'انصراف' }));
  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('cancelled'));
});
it('continues directly when there is no shared phone', async () => {
  setup([]);
  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('new'));
  expect(screen.queryByRole('dialog')).toBeNull();
});

const { Contacts } = await import('./pages/ContactsPage');
async function contactsSetup(phone = "09123456789") {
  const created: Record<string, unknown>[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/phone_matches/')) return new Response(JSON.stringify([existing]), {headers:{"X-Contact-Mobile-Unique":"false"}});
    if (init?.method === 'POST') { created.push(JSON.parse(String(init.body))); return new Response(JSON.stringify({ id: 14 }), { status: 201 }); }
    if (url.includes('/related/')) return new Response(JSON.stringify({ properties: [], property_cases: [], inquiries: [] }));
    return new Response(JSON.stringify({ count: 0, results: [], next: null }));
  }));
  render(<Contacts csrfToken="" navigate={() => undefined} />);
  expect(screen.queryByLabelText('نام و نام خانوادگی')).toBeNull();
  fireEvent.click(await screen.findByRole('button', { name: 'افزودن مخاطب' }));
  fireEvent.change(await screen.findByLabelText('نام و نام خانوادگی'), { target: { value: 'فرزند آزمایشی' } });
  fireEvent.change(screen.getByLabelText('شماره موبایل یا تلفن ثابت'), { target: { value: phone } });
  fireEvent.click(screen.getByRole('button', { name: 'ثبت مخاطب' }));
  return created;
}
it('creates the child separately and resets the form only after successful save', async () => {
  const created = await contactsSetup();
  fireEvent.click(await screen.findByRole('button', { name: 'ثبت به‌عنوان مخاطب جدید' }));
  await screen.findByText('مخاطب ثبت شد.');
  expect(created).toHaveLength(1);
  expect(created[0].full_name).toBe('فرزند آزمایشی');
  expect(screen.queryByLabelText('نام و نام خانوادگی')).toBeNull();
});
it('selecting an existing person does not post another record', async () => {
  const created = await contactsSetup();
  fireEvent.click(await screen.findByRole('button', { name: /پدر آزمایشی/ }));
  await screen.findByText('مخاطب موجود انتخاب شد؛ مخاطب تازه‌ای ثبت نشد.');
  expect(created).toHaveLength(0);
});
it('cancelling the duplicate choice preserves the form', async () => {
  const created = await contactsSetup();
  fireEvent.click(await screen.findByRole('button', { name: 'انصراف' }));
  expect(created).toHaveLength(0);
  expect((screen.getByLabelText('نام و نام خانوادگی') as HTMLInputElement).value).toBe('فرزند آزمایشی');
});

it('rejects a short phone before duplicate lookup or creation and preserves inputs', async () => {
  const created = await contactsSetup('123');
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('شماره تماس'));
  expect(created).toHaveLength(0);
  expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes('/phone_matches/') && new URL(String(url), 'http://localhost').searchParams.get('phone') === '123')).toBe(false);
  expect((screen.getByLabelText('شماره موبایل یا تلفن ثابت') as HTMLInputElement).value).toBe('123');
});

it('accepts Persian mobile digits and keeps the explicit shared-phone choice', async () => {
  const created = await contactsSetup('۰۹۱۲۳۴۵۶۷۸۹');
  fireEvent.click(await screen.findByRole('button', { name: 'ثبت به‌عنوان مخاطب جدید' }));
  await screen.findByText('مخاطب ثبت شد.');
  expect(created).toHaveLength(1);
  expect((created[0].phones as {phone: string}[])[0].phone).toBe('۰۹۱۲۳۴۵۶۷۸۹');
});
