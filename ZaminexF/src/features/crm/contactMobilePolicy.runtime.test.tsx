// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import {render, cleanup, fireEvent, screen, waitFor} from '@testing-library/react';
import { useContactChoice } from './components/ContactChoice';
import { Contacts } from './pages/ContactsPage';
import { CrmSettings } from './pages/CrmSettingsPage';

const person = { id: 42, full_name: 'شخص آزمایشی موجود', phones: [{phone: '09123456789'}] };
function Harness({phone = '۰۹۱۲۳۴۵۶۷۸۹'}: {phone?: string}) {
  const {chooseContact, choiceDialog} = useContactChoice('');
  const [result, setResult] = React.useState('');
  return <>{choiceDialog}<button onClick={async () => {
    const choice = await chooseContact(phone);
    setResult(choice === undefined ? 'cancelled' : choice === null ? 'new' : String(choice.id));
  }}>شروع</button><output>{result}</output></>;
}
afterEach(() => {cleanup(); vi.unstubAllGlobals();});
function setup(enabled = true, phone?: string, matches = [person]) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(matches), {headers: {'X-Contact-Mobile-Unique': String(enabled)}})));
  render(<Harness phone={phone}/>);
  fireEvent.click(screen.getByText('شروع'));
}
it('prevents a second person with an equivalent mobile and offers changing the number', async () => {
  setup();
  await screen.findByRole('dialog');
  expect(screen.queryByRole('button', {name: 'ثبت به‌عنوان مخاطب جدید'})).toBeNull();
  fireEvent.click(screen.getByRole('button', {name: 'تغییر شماره'}));
  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('cancelled'));
});
it('selects the existing person with the restriction enabled', async () => {
  setup(true, '+98 912 345 6789');
  fireEvent.click(await screen.findByRole('button', {name: /شخص آزمایشی موجود/}));
  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('42'));
});
it('allows shared mobile when the setting is off', async () => {
  setup(false);
  fireEvent.click(await screen.findByRole('button', {name: 'ثبت به‌عنوان مخاطب جدید'}));
  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('new'));
});
it('allows shared landline even when the setting is on', async () => {
  setup(true, '+982112345678');
  fireEvent.click(await screen.findByRole('button', {name: 'ثبت به‌عنوان مخاطب جدید'}));
  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('new'));
});
it('continues the current flow for a mobile with no matches', async () => {
  setup(true, '09123456780', []);
  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('new'));
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('shows the setting enabled and saves disabling it in workflow settings', async () => {
  const writes: Record<string, unknown>[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_input: unknown, init?: RequestInit) => {
    if (init?.method === 'PATCH') writes.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({prevent_duplicate_contact_mobile:true, default_assignment_due_days:5, updated_at:'2026-11-14'}));
  }));
  render(<CrmSettings csrfToken="" navigate={() => undefined}/>);
  const checkbox = await screen.findByRole('checkbox', {name:'جلوگیری از ثبت موبایل تکراری اشخاص'});
  await waitFor(() => expect((checkbox as HTMLInputElement).checked).toBe(true));
  fireEvent.click(checkbox);
  fireEvent.click(screen.getByRole('button', {name:'ذخیره تنظیمات'}));
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0].prevent_duplicate_contact_mobile).toBe(false);
});

it('preserves the person form when choosing to change a duplicate mobile', async () => {
  const writes: unknown[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: unknown, init?: RequestInit) => {
    if (init?.method === 'POST') writes.push(init.body);
    return String(input).includes('/phone_matches/') ? new Response(JSON.stringify([person]), {headers:{'X-Contact-Mobile-Unique':'true'}}) : new Response(JSON.stringify({results:[], count:0}));
  }));
  render(<Contacts csrfToken="" navigate={() => undefined}/>);
  fireEvent.click(await screen.findByRole('button', {name:'افزودن مخاطب'}));
  fireEvent.change(screen.getByLabelText('نام و نام خانوادگی'), {target:{value:'شخص آزمایشی تازه'}});
  fireEvent.change(screen.getByLabelText('شماره موبایل یا تلفن ثابت'), {target:{value:'09123456789'}});
  fireEvent.click(screen.getByRole('button', {name:'ثبت مخاطب'}));
  fireEvent.click(await screen.findByRole('button', {name:'تغییر شماره'}));
  await waitFor(() => expect(screen.queryByRole('dialog', {name:'این شماره تماس قبلاً برای مخاطبی ثبت شده'})).toBeNull());
  expect((screen.getByLabelText('نام و نام خانوادگی') as HTMLInputElement).value).toBe('شخص آزمایشی تازه');
  expect((screen.getByLabelText('شماره موبایل یا تلفن ثابت') as HTMLInputElement).value).toBe('09123456789');
  expect(writes).toHaveLength(0);
});
