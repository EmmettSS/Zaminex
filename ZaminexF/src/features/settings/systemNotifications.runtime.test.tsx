import { ToastContainer } from '../../shared/components/ui/ToastContainer';
import {ALL_PERMISSION_CODES} from "../../shared/lib/permissions";
// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SystemNotificationsSettings } from './components/SystemNotificationsSettings';
const config = { notification_preferences: {}, automatic_followups_enabled: true, automatic_tasks_enabled: true,
 notification_catalog: [{ key:'task_assigned',label:'وظیفه جدید',description:'اطلاع ایجاد وظیفه برای مسئول',channel:'internal' }] };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('saves global switches only on explicit save and keeps draft on failure', async () => {
 let saved: any;
 vi.stubGlobal('fetch', vi.fn(async (_url, init) => {
  if (init?.method === 'PATCH') { saved = JSON.parse(init.body); return new Response(JSON.stringify({detail:'ذخیره ناموفق'}), {status:400}); }
  return new Response(JSON.stringify(config));
 }));
 render(<><ToastContainer/><SystemNotificationsSettings canManageNotifications canManageAutomation csrfToken="" /></>);
 const toggle = await screen.findByRole('switch', {name:'وظیفه جدید'});
 expect(toggle.getAttribute('aria-checked')).toBe('true');
 fireEvent.click(toggle);
 expect(saved).toBeUndefined();
 fireEvent.click(screen.getByRole('button', {name:'ذخیره تنظیمات اعلانات'}));
 await screen.findByText('ذخیره ناموفق');
 expect(saved.notification_preferences.task_assigned).toBe(false);
 expect(toggle.getAttribute('aria-checked')).toBe('false');
});
it('shows automation switches and persists them', async () => {
 let saved: any;
 vi.stubGlobal('fetch', vi.fn(async (_url, init) => {
  if (init?.method === 'PATCH') { saved = JSON.parse(init.body); return new Response(JSON.stringify({...config,...saved})); }
  return new Response(JSON.stringify(config));
 }));
 render(<><ToastContainer/><SystemNotificationsSettings canManageNotifications canManageAutomation csrfToken="" /></>);
 await screen.findByRole('switch', {name:'وظیفه جدید'});
 fireEvent.click(screen.getByRole('tab',{name:'پیگیری‌ها و وظایف خودکار'}));
 fireEvent.click(screen.getByRole('switch',{name:'ساخت پیگیری خودکار'}));
 fireEvent.click(screen.getByRole('switch',{name:'ساخت وظیفه خودکار'}));
 fireEvent.click(screen.getByRole('button',{name:'ذخیره تنظیمات اعلانات'}));
 await waitFor(()=>expect(saved.automatic_tasks_enabled).toBe(false));
 expect(saved.automatic_followups_enabled).toBe(false);
 await screen.findByText('تنظیمات اعلانات ذخیره شد.');
});
it('offers retry after loading failure and defaults absent preferences to enabled', async () => {
 let attempts=0;
 vi.stubGlobal('fetch', vi.fn(async ()=>{
  attempts++;
  return attempts===1 ? new Response(JSON.stringify({detail:'دریافت ناموفق'}),{status:500}) : new Response(JSON.stringify(config));
 }));
 render(<><ToastContainer/><SystemNotificationsSettings canManageNotifications canManageAutomation csrfToken=""/></>);
 await screen.findByText('دریافت ناموفق');
 expect(screen.queryByRole('switch')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'تلاش دوباره'}));
 const toggle=await screen.findByRole('switch',{name:'وظیفه جدید'});
 expect(toggle.getAttribute('aria-checked')).toBe('true');
});
it('registers an admin-only settings route', async()=>{
 const {pageIsAllowed}=await import('../../shared/lib/permissions');
 const {getSettingsEntries}=await import('../../shared/lib/navigation');
 expect(pageIsAllowed('settings-notifications','admin',[])).toBe(false);
 for(const role of ['range_manager','consultant','finance'] as const){
  expect(pageIsAllowed('settings-notifications',role,[])).toBe(false);
  expect(getSettingsEntries(role,[]).some(item=>item.page==='settings-notifications')).toBe(false);
 }
 expect(getSettingsEntries('admin',['notification.manage']).some(item=>item.page==='settings-notifications')).toBe(true);
});
it('groups specific events with their own explanation and independent switches',async()=>{
 const data={...config,notification_catalog:[
  {key:'event.public_interest',label:'علاقه‌مندی متقاضی در صفحه عمومی',description:'پس از انتخاب علاقه‌مندم، معرفی‌کننده اصلی مطلع می‌شود.',channel:'internal',group:'معرفی و بازدید'},
  {key:'event.introduction_created',label:'معرفی فایل به متقاضی',description:'کارشناس سمت ملک مطلع می‌شود.',channel:'internal',group:'معرفی و بازدید'}]};
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify(data))));
 render(<><ToastContainer/><SystemNotificationsSettings canManageNotifications canManageAutomation csrfToken=""/></>);
 const interest=await screen.findByRole('switch',{name:'علاقه‌مندی متقاضی در صفحه عمومی'});
 expect(screen.getByRole('heading',{name:'معرفی و بازدید'})).toBeTruthy();
 expect(screen.getByText('پس از انتخاب علاقه‌مندم، معرفی‌کننده اصلی مطلع می‌شود.')).toBeTruthy();
 fireEvent.click(interest);
 expect(interest.getAttribute('aria-checked')).toBe('false');
 expect(screen.getByRole('switch',{name:'معرفی فایل به متقاضی'}).getAttribute('aria-checked')).toBe('true');
});

it('inserts listing tags at the cursor and saves the template', async()=>{
 let saved: any;
 const listingConfig = {...config, listing_sms_title_template:'#deal_type#', notification_catalog:[...config.notification_catalog,{key:'sms.listing',label:'فعال‌شدن عرضه',description:'پیامک مالکین',channel:'sms'}]};
 vi.stubGlobal('fetch',vi.fn(async(_url,init)=>{
  if(init?.method==='PATCH'){saved=JSON.parse(init.body);return new Response(JSON.stringify({...listingConfig,...saved}));}
  return new Response(JSON.stringify(listingConfig));
 }));
 render(<><ToastContainer/><SystemNotificationsSettings canManageNotifications canManageAutomation csrfToken=""/></>);
 const input=await screen.findByRole('textbox',{name:'قالب عنوان پیامک مالکین عرضه'}) as HTMLTextAreaElement;
 fireEvent.change(input,{target:{value:'نوع: '}});
 input.setSelectionRange(5,5);
 fireEvent.click(screen.getByRole('button',{name:'نوع معامله'}));
 expect(input.value).toBe('نوع: #deal_type#');
 expect(screen.getByText('نوع: فروش')).toBeTruthy();
 fireEvent.change(input,{target:{value:''}});
 for(const label of ['نوع معامله','نوع ملک','متراژ','محله']) {
  input.setSelectionRange(input.value.length,input.value.length);
  fireEvent.click(screen.getByRole('button',{name:label}));
 }
 expect(input.value).toBe('#deal_type##property_type##area##region#');
 fireEvent.click(screen.getByRole('button',{name:'ذخیره تنظیمات اعلانات'}));
 await waitFor(()=>expect(saved.listing_sms_title_template).toBe('#deal_type##property_type##area##region#'));
 await screen.findByText('تنظیمات اعلانات ذخیره شد.');
 expect((screen.getByRole('button',{name:'ذخیره تنظیمات اعلانات'}) as HTMLButtonElement).disabled).toBe(true);
});

it('shows range assignment switches separately and explains linked automated work', async()=>{
 let saved:any;
 const events=[['no_match','ارجاع بدون رنج منطبق'],['choose_range','انتخاب رنج در هم‌پوشانی'],['range_selected','ارجاع به مدیر رنج'],['assigned','تعیین کارشناس ارجاع'],['reassigned','تغییر کارشناس ارجاع'],['review','بازبینی ارجاع']];
 const data={...config,notification_catalog:events.map(([key,label])=>({key:`event.range_route_${key}`,label,description:'اعلان مستقل ارجاع',channel:'internal',group:'ارجاع مستقل رنج'}))};
 vi.stubGlobal('fetch',vi.fn(async(_url,init)=>{
  if(init?.method==='PATCH'){saved=JSON.parse(init.body);return new Response(JSON.stringify({...data,...saved}));}
  return new Response(JSON.stringify(data));
 }));
 render(<><ToastContainer/><SystemNotificationsSettings canManageNotifications canManageAutomation csrfToken=""/></>);
 const assignment=await screen.findByRole('switch',{name:'تعیین کارشناس ارجاع'});
 fireEvent.click(assignment);
 fireEvent.click(screen.getByRole('button',{name:'ذخیره تنظیمات اعلانات'}));
 await waitFor(()=>expect(saved.notification_preferences['event.range_route_assigned']).toBe(false));
 expect(screen.getByRole('switch',{name:'تغییر کارشناس ارجاع'}).getAttribute('aria-checked')).toBe('true');
 fireEvent.click(screen.getByRole('tab',{name:'پیگیری‌ها و وظایف خودکار'}));
 expect(screen.getByText(/برای مراحل زیر پیگیری ساخته می‌شود/)).toBeTruthy();
});

it('groups editable automatic work under its parent switch and saves channel-specific copy', async()=>{
 let saved:any;
 const row={key:'followup.inquiry_search',event:'inquiry_search',channel:'followup',group:'درخواست متقاضی',label:'پیداکردن و معرفی ملک',enabled:true,title:'ملک مناسب برای #code#',description:'برای #deal_type# در #district# جست‌وجو کنید.',tags:[{key:'code',label:'شماره درخواست',sample:'ZF-1206'},{key:'deal_type',label:'نوع معامله',sample:'فروش'},{key:'district',label:'محله',sample:'گلستان'}]};
 const data={...config,automation_preferences:{},automation_catalog:[row,{...row,key:'task.inquiry_search',channel:'task'}]};
 vi.stubGlobal('fetch',vi.fn(async(_url,init)=>{
  if(init?.method==='PATCH'){saved=JSON.parse(init.body);return new Response(JSON.stringify({...data,...saved}));}
  return new Response(JSON.stringify(data));
 }));
 render(<><ToastContainer/><SystemNotificationsSettings canManageNotifications canManageAutomation csrfToken=""/></>);
 await screen.findByRole('switch',{name:'وظیفه جدید'});
 fireEvent.click(screen.getByRole('tab',{name:'پیگیری‌ها و وظایف خودکار'}));
 const title=screen.getByRole('textbox',{name:'عنوان پیگیری: پیداکردن و معرفی ملک'}) as HTMLInputElement;
 fireEvent.change(title,{target:{value:'تماس درباره #code#'}});
 fireEvent.click(screen.getByRole('switch',{name:'پیگیری: پیداکردن و معرفی ملک'}));
 fireEvent.click(screen.getByRole('switch',{name:'ساخت پیگیری خودکار'}));
 expect(screen.queryByRole('textbox',{name:'عنوان پیگیری: پیداکردن و معرفی ملک'})).toBeNull();
 fireEvent.click(screen.getByRole('switch',{name:'ساخت پیگیری خودکار'}));
 expect((screen.getByRole('textbox',{name:'عنوان پیگیری: پیداکردن و معرفی ملک'}) as HTMLInputElement).value).toBe('تماس درباره #code#');
 expect(screen.getByRole('switch',{name:'وظیفه: پیداکردن و معرفی ملک'}).getAttribute('aria-checked')).toBe('true');
 fireEvent.click(screen.getByRole('button',{name:'ذخیره تنظیمات اعلانات'}));
 await waitFor(()=>expect(saved.automation_preferences['followup.inquiry_search']).toMatchObject({enabled:false,title:'تماس درباره #code#'}));
});

it('separates notification access from automation access and does not fetch without permission', async()=>{
 const fetcher=vi.fn(async()=>new Response(JSON.stringify(config)));vi.stubGlobal('fetch',fetcher);
 const view=render(<><ToastContainer/><SystemNotificationsSettings csrfToken=""/></>);
 expect(fetcher).not.toHaveBeenCalled();
 view.rerender(<><ToastContainer/><SystemNotificationsSettings canManageNotifications csrfToken=""/></>);
 await screen.findByRole('switch',{name:'وظیفه جدید'});
 expect(screen.queryByRole('tab',{name:'پیگیری‌ها و وظایف خودکار'})).toBeNull();
 view.rerender(<><ToastContainer/><SystemNotificationsSettings canManageAutomation csrfToken=""/></>);
 await screen.findByRole('switch',{name:'ساخت پیگیری خودکار'});
 expect(screen.queryByRole('tab',{name:'اعلانات'})).toBeNull();
 view.rerender(<><ToastContainer/><SystemNotificationsSettings csrfToken=""/></>);
 expect(screen.queryByRole('switch',{name:'ساخت پیگیری خودکار'})).toBeNull();
});
