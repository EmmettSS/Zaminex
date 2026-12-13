// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import {render, cleanup, fireEvent, screen, waitFor, within} from '@testing-library/react';
import { Contacts } from './pages/ContactsPage';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const contact = { id: 41, version: 3, full_name: 'مخاطب آزمایشی', national_code: '', email: '', notes: 'یادداشت خصوصی', can_access_internal: true, duplicate_phone_ids: [42], phones: [{phone:'02112345678',label:'منزل',is_primary:false},{phone:'09123456789',label:'موبایل',is_primary:true}] };
function setup({ internal = true, relatedError = false } = {}) {
  let fail = relatedError;
  const patches: Record<string, unknown>[] = [];
  const navigate = vi.fn();
  const fetcher = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    if (init?.method === 'PATCH') { patches.push(JSON.parse(String(init.body))); return new Response(JSON.stringify({...contact, version:4})); }
    if (url.includes('/related/')) return fail ? new Response(JSON.stringify({detail:'دریافت ناموفق'}),{status:503}) : new Response(JSON.stringify({properties:[],property_cases:[{id:9,type:'property_case',code:'آزمایشی-۹',status:'PENDING',can_view_detail:true}],inquiries:[]}));
    return new Response(JSON.stringify({results:[{...contact,can_access_internal:internal}],next:null}));
  });
  vi.stubGlobal('fetch', fetcher);
  render(<Contacts csrfToken="" navigate={navigate}/>);
  return { navigate, patches, fetcher, recover: () => {fail=false;} };
}
it('opens details on demand, shows the primary phone, and preserves search when closed', async () => {
  const { navigate, fetcher } = setup();
  const table = await screen.findByRole('table', {name:'فهرست مخاطبان'});
  expect(within(table).getByText('09123456789')).toBeTruthy();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(fetcher.mock.calls.some(([url]) => String(url).includes('/related/'))).toBe(false);
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'آزمایشی'}});
  const open = await screen.findByRole('button',{name:'مشاهده جزئیات مخاطب آزمایشی'});
  open.focus(); fireEvent.click(open);
  const dialog = await screen.findByRole('dialog',{name:'جزئیات مخاطب'});
  expect(within(dialog).getByText('02112345678')).toBeTruthy();
  fireEvent.click(await within(dialog).findByRole('button',{name:/آزمایشی-۹/}));
  expect(navigate).toHaveBeenCalledWith('crm-property-cases',9);
  fireEvent.click(within(dialog).getByRole('button',{name:'بستن پنجره'}));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('آزمایشی');
  expect(navigate).toHaveBeenLastCalledWith('crm-contacts');
  expect(document.activeElement).toBe(open);
});
it('reports related-data failures without claiming there are no properties or cases and can retry', async () => {
  const { recover } = setup({relatedError:true});
  fireEvent.click(await screen.findByRole('button',{name:'مشاهده جزئیات مخاطب آزمایشی'}));
  const dialog = await screen.findByRole('dialog',{name:'جزئیات مخاطب'});
  await within(dialog).findByRole('alert');
  expect(within(dialog).queryByText(/ملکی.*متصل نیست|پروندهٔ مرتبطی ثبت نشده/)).toBeNull();
  recover();fireEvent.click(within(dialog).getByRole('button',{name:'تلاش دوباره دریافت ارتباط‌ها'}));
  await within(dialog).findByRole('button',{name:/آزمایشی-۹/});
});
it('preserves other numbers and authorized notes when editing the primary phone', async () => {
  const { patches } = setup();
  fireEvent.click(await screen.findByRole('button',{name:'مشاهده جزئیات مخاطب آزمایشی'}));
  const dialog = await screen.findByRole('dialog',{name:'جزئیات مخاطب'});
  fireEvent.click(within(dialog).getByRole('button',{name:'ویرایش مخاطب'}));
  fireEvent.change(within(dialog).getByLabelText('شماره موبایل یا تلفن ثابت'),{target:{value:'09120000000'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'ذخیره'}));
  await waitFor(()=>expect(patches).toHaveLength(1));
  expect(patches[0]).toMatchObject({version:3,notes:'یادداشت خصوصی',phones:[{phone:'02112345678',label:'منزل',is_primary:false},{phone:'09120000000',label:'موبایل',is_primary:true}]});
});
it('does not display or submit internal notes without permission', async () => {
  const { patches } = setup({internal:false});
  fireEvent.click(await screen.findByRole('button',{name:'مشاهده جزئیات مخاطب آزمایشی'}));
  const dialog = await screen.findByRole('dialog',{name:'جزئیات مخاطب'});
  expect(within(dialog).queryByText('یادداشت خصوصی')).toBeNull();
  fireEvent.click(within(dialog).getByRole('button',{name:'ویرایش مخاطب'}));
  expect(within(dialog).queryByLabelText('یادداشت داخلی')).toBeNull();
  fireEvent.click(within(dialog).getByRole('button',{name:'ذخیره'}));
  await waitFor(()=>expect(patches).toHaveLength(1));
  expect(patches[0]).not.toHaveProperty('notes');
});
it('asks before discarding edited contact details and keeps the draft when returning', async () => {
  setup();
  fireEvent.click(await screen.findByRole('button',{name:'مشاهده جزئیات مخاطب آزمایشی'}));
  const dialog = await screen.findByRole('dialog',{name:'جزئیات مخاطب'});
  fireEvent.click(within(dialog).getByRole('button',{name:'ویرایش مخاطب'}));
  fireEvent.change(within(dialog).getByLabelText('نام و نام خانوادگی'),{target:{value:'نام تازه آزمایشی'}});
  fireEvent.keyDown(document,{key:'Escape'});
  const confirmation = await screen.findByRole('dialog',{name:'تغییرات ذخیره نشده'});
  fireEvent.click(within(confirmation).getByRole('button',{name:'ادامه ویرایش'}));
  expect((within(dialog).getByLabelText('نام و نام خانوادگی') as HTMLInputElement).value).toBe('نام تازه آزمایشی');
  fireEvent.click(within(dialog).getByRole('button',{name:'بستن پنجره'}));
  fireEvent.click(within(await screen.findByRole('dialog',{name:'تغییرات ذخیره نشده'})).getByRole('button',{name:'خروج بدون ذخیره'}));
  expect(screen.queryByRole('dialog')).toBeNull();
});
