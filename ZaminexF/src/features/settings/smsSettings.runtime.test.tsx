// @vitest-environment jsdom
import React from 'react';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SmsSettings } from './components/SmsSettings';

import { subscribeToToasts } from '../../shared/lib/utils';
const notifications = vi.fn();
let unsubscribe: () => void;
beforeEach(() => { notifications.mockClear(); unsubscribe = subscribeToToasts(notifications); });
afterEach(() => { unsubscribe(); cleanup(); vi.unstubAllGlobals(); });
const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type':'application/json' } });
it('saves separate templates and preserves input on failure', async () => {
 const fetcher = vi.fn(async (_url: unknown, init?: RequestInit) => init?.method === 'PATCH' ? response({ detail:'ذخیره ناموفق' }, 400) : response({ notification_enabled:false, notification_public_base_url:'https://example.test' }));
 vi.stubGlobal('fetch', fetcher);
 render(<SmsSettings csrfToken="test" />);
 fireEvent.click(screen.getByRole('tab', { name:'SMS.ir' }));
 const input = await screen.findByLabelText('کد قالب SMS.ir — تعیین یا تغییر کارشناس برای مشتری');
 await waitFor(() => expect((input as HTMLInputElement).disabled).toBe(false));
 fireEvent.change(input, { target:{ value:'12345' } });
 fireEvent.click(screen.getByRole('button', { name:'ذخیره تنظیمات پیامک' }));
 await waitFor(() => expect(notifications).toHaveBeenCalledWith({type:'error',message:'ذخیره ناموفق'}));
 expect((input as HTMLInputElement).value).toBe('12345');
 const call = fetcher.mock.calls.find(([, init]) => init?.method === 'PATCH');
 expect(JSON.parse(String(call?.[1]?.body)).smsir_assignment_template_id).toBe('12345');
});
it('shows archive with honest status and recipient', async () => {
 vi.stubGlobal('fetch', vi.fn(async (url: unknown) => String(url).includes('sms-archive') ? response({ count:1, results:[{ id:1, kind_label:'ارسال لینک معرفی‌ها', recipient:'09121111111', text:'پیام آزمایشی', status_label:'نتیجه نامشخص', provider:'', error:'پنل سرویس بررسی شود.', created_at:'2026-11-09T08:00:00Z' }] }) : response({})));
 render(<SmsSettings csrfToken="test" />);
 fireEvent.click(screen.getByRole('tab', { name:'آرشیو پیامک‌ها' }));
 expect(await screen.findByText('پیام آزمایشی')).toBeTruthy();
 expect(screen.getByText('09121111111')).toBeTruthy();
 expect(screen.getByText('پنل سرویس بررسی شود.')).toBeTruthy();
});

it('loads and saves the existing login Verify template in the manager panel', async () => {
 const fetcher = vi.fn(async (_url: unknown, init?: RequestInit) => response(init?.method === 'PATCH' ? JSON.parse(String(init.body)) : { smsir_template_id:'111', kavenegar_template_name:'login' }));
 vi.stubGlobal('fetch', fetcher);
 render(<SmsSettings csrfToken="test" />);
 fireEvent.click(screen.getByRole('tab', { name:'SMS.ir' }));
 const input = await screen.findByLabelText('کد قالب SMS.ir — کد ورود');
 await waitFor(() => expect((input as HTMLInputElement).value).toBe('111'));
 fireEvent.change(input, { target:{ value:'222' } });
 fireEvent.change(screen.getByLabelText('کلید API SMS.ir'), { target:{ value:'new-test-key' } });
 fireEvent.click(screen.getByRole('button', { name:'ذخیره تنظیمات پیامک' }));
 await waitFor(() => expect(notifications).toHaveBeenCalledWith({type:'success',message:'تنظیمات پیامک ذخیره شد.'}));
 expect(screen.queryByText('تنظیمات پیامک ذخیره شد.')).toBeNull();
 const call = fetcher.mock.calls.find(([, init]) => init?.method === 'PATCH');
 expect(JSON.parse(String(call?.[1]?.body)).smsir_template_id).toBe('222');
 expect(JSON.parse(String(call?.[1]?.body)).smsir_api_key).toBe('new-test-key');
 expect((screen.getByLabelText('کلید API SMS.ir') as HTMLInputElement).value).toBe('');
});

it('separates providers and keeps edits across tabs including the archive', async () => {
 const fetcher = vi.fn(async (url: unknown, init?: RequestInit) => String(url).includes('sms-archive') ? response({results:[], count:0}) : response(init?.method === 'PATCH' ? JSON.parse(String(init.body)) : { notification_public_base_url:'https://example.test', smsir_template_id:'111', kavenegar_template_name:'old' }));
 vi.stubGlobal('fetch', fetcher);
 render(<SmsSettings csrfToken="test" />);
 expect(screen.getByRole('tab', {name:'عمومی'}).getAttribute('aria-selected')).toBe('true');
 await screen.findByLabelText('نشانی پایه سایت و لینک معرفی مشتری');
 expect(screen.queryByLabelText('کد قالب SMS.ir — کد ورود')).toBeNull();
 fireEvent.click(screen.getByRole('tab', {name:'SMS.ir'}));
 const sms = await screen.findByLabelText('کد قالب SMS.ir — کد ورود');
 await waitFor(() => expect((sms as HTMLInputElement).value).toBe('111'));
 expect(screen.queryByLabelText('نام قالب کاوه‌نگار — کد ورود')).toBeNull();
 fireEvent.change(sms, {target:{value:'222'}});
 fireEvent.click(screen.getByRole('tab', {name:'کاوه‌نگار'}));
 const kave = screen.getByLabelText('نام قالب کاوه‌نگار — کد ورود');
 expect(screen.queryByLabelText('کد قالب SMS.ir — کد ورود')).toBeNull();
 fireEvent.change(kave, {target:{value:'newlogin'}});
 fireEvent.click(screen.getByRole('tab', {name:'آرشیو پیامک‌ها'}));
 fireEvent.click(screen.getByRole('tab', {name:'SMS.ir'}));
 expect((screen.getByLabelText('کد قالب SMS.ir — کد ورود') as HTMLInputElement).value).toBe('222');
 fireEvent.click(screen.getByRole('button', {name:'ذخیره تنظیمات پیامک'}));
 await waitFor(() => expect(notifications).toHaveBeenCalledWith({type:'success',message:'تنظیمات پیامک ذخیره شد.'}));
 expect(screen.queryByText('تنظیمات پیامک ذخیره شد.')).toBeNull();
 const call = fetcher.mock.calls.find(([, init]) => init?.method === 'PATCH');
 expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({smsir_template_id:'222', kavenegar_template_name:'newlogin'});
});

it('supports RTL arrow navigation between SMS tabs', () => {
 vi.stubGlobal('fetch', vi.fn(async () => response({})));
 render(<SmsSettings csrfToken="test" />);
 const general = screen.getByRole('tab', {name:'عمومی'});
 general.focus();
 fireEvent.keyDown(general, {key:'ArrowLeft'});
 expect(screen.getByRole('tab', {name:'SMS.ir'}).getAttribute('aria-selected')).toBe('true');
 expect(document.activeElement).toBe(screen.getByRole('tab', {name:'SMS.ir'}));
});

it('announces settings and archive load failures through the shared toast channel', async () => {
 vi.stubGlobal('fetch', vi.fn(async (url: unknown) => response({detail:String(url).includes('sms-archive') ? 'آرشیو در دسترس نیست' : 'تنظیمات در دسترس نیست'}, 500)));
 render(<SmsSettings csrfToken="test" />);
 await waitFor(() => expect(notifications).toHaveBeenCalledWith({type:'error',message:'تنظیمات در دسترس نیست'}));
 expect(screen.getByRole('button', {name:'تلاش دوباره'})).toBeTruthy();
 fireEvent.click(screen.getByRole('tab', {name:'آرشیو پیامک‌ها'}));
 await waitFor(() => expect(notifications).toHaveBeenCalledWith({type:'error',message:'آرشیو در دسترس نیست'}));
});

it('shows a saved-key placeholder and reveals the saved value only on request', async () => {
 vi.stubGlobal('fetch', vi.fn(async (url: unknown) => String(url).includes('reveal-key') ? response({key:'saved-test-key'}) : response({smsir_configured:true})));
 render(<SmsSettings csrfToken="test" />);
 fireEvent.click(screen.getByRole('tab', {name:'SMS.ir'}));
 const input = screen.getByLabelText('کلید API SMS.ir') as HTMLInputElement;
 await waitFor(() => expect(input.placeholder).toBe('••••••••••••'));
 expect(input.type).toBe('password');
 fireEvent.click(screen.getByRole('button', {name:'نمایش کلید SMS.ir'}));
 await waitFor(() => expect(input.value).toBe('saved-test-key'));
 expect(input.type).toBe('text');
 fireEvent.click(screen.getByRole('button', {name:'پنهان‌کردن کلید SMS.ir'}));
 expect(input.type).toBe('password');
});

it('saves separate reception templates for both providers', async () => {
 const fetcher = vi.fn(async (_url: unknown, init?: RequestInit) => init?.method === 'PATCH'
  ? response(JSON.parse(String(init.body)))
  : response({notification_enabled:false, notification_public_base_url:'https://example.test'}));
 vi.stubGlobal('fetch', fetcher);
 render(<SmsSettings csrfToken="test" />);
 fireEvent.click(screen.getByRole('tab', {name:'SMS.ir'}));
 const smsir = await screen.findByLabelText('کد قالب SMS.ir — سرنخ جدید برای کارتابل پذیرش');
 fireEvent.change(smsir, {target:{value:'456'}});
 fireEvent.click(screen.getByRole('tab', {name:'کاوه‌نگار'}));
 const backup = await screen.findByLabelText('نام قالب کاوه‌نگار — سرنخ جدید برای کارتابل پذیرش');
 fireEvent.change(backup, {target:{value:'reception'}});
 fireEvent.click(screen.getByRole('button', {name:'ذخیره تنظیمات پیامک'}));
 await waitFor(() => expect(fetcher.mock.calls.some(([,init]) => init?.method === 'PATCH')).toBe(true));
 const saved = fetcher.mock.calls.find(([,init]) => init?.method === 'PATCH');
 expect(JSON.parse(String(saved?.[1]?.body))).toMatchObject({smsir_reception_template_id:'456', kavenegar_reception_template_name:'reception'});
});

it('saves publication and negotiation template IDs with explicit variable guidance', async () => {
 const fetcher = vi.fn(async (_url: unknown, init?: RequestInit) => response(init?.method === 'PATCH' ? JSON.parse(String(init.body)) : {}));
 vi.stubGlobal('fetch', fetcher);
 render(<SmsSettings csrfToken="test" />);
 fireEvent.click(screen.getByRole('tab', { name:'SMS.ir' }));
 const listing = await screen.findByLabelText('کد قالب SMS.ir — ثبت فایل عرضه برای مالک');
 await waitFor(() => expect((listing as HTMLInputElement).disabled).toBe(false));
 fireEvent.change(listing, {target:{value:'321'}});
 fireEvent.change(screen.getByLabelText('کد قالب SMS.ir — زمان مذاکره مدیر کل'), {target:{value:'322'}});
 expect(screen.getByText(/TITLE؛ عنوان کامل عرضه/)).toBeTruthy();
 expect(screen.getByText(/CODE، DATE، TIME/)).toBeTruthy();
 fireEvent.click(screen.getByRole('button', {name:'ذخیره تنظیمات پیامک'}));
 await waitFor(() => expect(fetcher.mock.calls.some(([,init]) => init?.method === 'PATCH')).toBe(true));
 const body = JSON.parse(String(fetcher.mock.calls.find(([,init]) => init?.method === 'PATCH')?.[1]?.body));
 expect(body.smsir_listing_template_id).toBe('321');
 expect(body.smsir_negotiation_template_id).toBe('322');
});
