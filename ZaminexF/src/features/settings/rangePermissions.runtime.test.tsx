// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SettingsPage } from './pages/SettingsPage';
import { PermissionProvider, pageIsAllowed, permissionIsAllowed } from '../../shared/lib/permissions';
import type { Role } from '../../shared/lib/types';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const range = {id: 1, deal_type_ids:[10,11], district_ids:[20,21], city_ids:[30], name:'رنج آزمایشی', managers:[], members:[{id:2,name:'عضو آزمایشی',username:'test',role:'AGENT'}]};
function setup(role: Role, permissions: string[], failed = false, extraCity = false) {
  const calls: {url:string; method:string; body?: BodyInit | null}[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: unknown, init?: RequestInit) => {
    const url=String(input), method=init?.method || 'GET';
    calls.push({url,method,body:init?.body});
    if (url.includes('/range-users/')) return new Response(JSON.stringify({managers:[],members:[],deal_types:[{id:10,name:'فروش'},{id:11,name:'اجاره'}],cities:[{id:30,name:'ساری'},...(extraCity?[{id:31,name:'بابل'}]:[])],districts:[{id:20,name:'معلم',city_id:30},{id:21,name:'فرهنگ',city_id:30},...(extraCity?[{id:22,name:'مرکزی',city_id:31}]:[])]}));
    if (method==='DELETE') return new Response(null,{status:204});
    if (method==='POST' || method==='PATCH') return new Response(JSON.stringify({...range,id:3}));
    return new Response(JSON.stringify(failed ? {detail:'خطای دریافت آزمایشی'} : [range]),{status:failed ? 500 : 200});
  }));
  render(<PermissionProvider role={role} permissions={permissions}><SettingsPage page="settings-ranges" role={role} navigate={() => undefined} csrfToken="" /></PermissionProvider>);
  return calls;
}
it.each(['general_manager','internal_manager','range_manager'] as Role[])('allows company manager %s to create edit and delete',async role => {
  const calls=setup(role,['scope.view','scope.create','scope.edit','scope.delete']);
  await screen.findByText('رنج آزمایشی');
  expect(screen.getByRole('button',{name:/افزودن رنج/})).toBeTruthy();
  fireEvent.change(screen.getByLabelText('نام رنج'),{target:{value:'جدید آزمایشی'}});
  fireEvent.click(screen.getByRole('button',{name:/افزودن رنج/}));
  await waitFor(()=>expect(calls.some(c=>c.method==='POST')).toBe(true));
  expect(screen.getAllByRole('button',{name:/ویرایش/}).length).toBeGreaterThan(0);
  fireEvent.click(screen.getAllByRole('button',{name:/حذف/})[0]);
  expect(calls.some(c=>c.method==='DELETE')).toBe(false);
  fireEvent.click(await screen.findByRole('button',{name:/تایید/}));
  await waitFor(()=>expect(calls.some(c=>c.method==='DELETE')).toBe(true));
});
it('shows range manager own members without mutation controls or user options without write grants',async()=>{
  const calls=setup('range_manager',['scope.view']);
  await screen.findByText(/عضو آزمایشی/);
  expect(screen.queryByLabelText('نام رنج')).toBeNull();
  expect(screen.queryByRole('button',{name:/افزودن رنج|ویرایش|حذف/})).toBeNull();
  expect(calls.some(c=>c.url.includes('/range-users/'))).toBe(false);
});
it('supports edit without create or delete',async()=>{
  setup('general_manager',['scope.view','scope.edit']);
  fireEvent.click(await screen.findByRole('button',{name:/ویرایش/}));
  expect(screen.getByLabelText('نام رنج')).toBeTruthy();
  expect(screen.getByRole('button',{name:/ذخیره تغییرات/})).toBeTruthy();
  expect(screen.queryByRole('button',{name:/افزودن رنج|حذف/})).toBeNull();
});
it('does not describe a failed request as an empty range list',async()=>{
  setup('general_manager',['scope.view'],true);
  await screen.findByText('خطا در دریافت رنج‌ها؛ دوباره تلاش کنید.');
  expect(screen.queryByText('رنجی ثبت نشده است.')).toBeNull();
});
it('guards route and range manager write permissions',()=>{
  expect(pageIsAllowed('settings-ranges','consultant',[])).toBe(false);
  expect(permissionIsAllowed('scope.delete','range_manager')).toBe(true);
  expect(pageIsAllowed('settings-ranges','range_manager',['scope.view'])).toBe(true);
});
it('lets system manager toggle each range write grant for range manager',async()=>{
  let permissions=['scope.view'];
  const codes=['scope.create','scope.edit','scope.delete'];
  const labels=['ثبت رنج','ویرایش رنج و اعضا','حذف رنج'];
  vi.stubGlobal('fetch',vi.fn(async (_input: unknown,init?: RequestInit)=>{
    if(init?.method==='PATCH') permissions=JSON.parse(String(init.body)).permissions;
    return new Response(JSON.stringify({permissions:codes.map((code,i)=>({code,label:labels[i],group:'رنج‌ها',groupOrder:19,order:i})),roles:[{code:'RANGE_MANAGER',name:'مدیر رنج',isLocked:false,permissions}]}));
  }));
  render(<PermissionProvider role="admin" permissions={['role.manage']}><SettingsPage page="settings-permissions" role="admin" navigate={()=>undefined} csrfToken=""/></PermissionProvider>);
  for(let i=0;i<codes.length;i++){
    const box=await screen.findByRole('checkbox',{name:`${labels[i]} برای مدیر رنج`}) as HTMLInputElement;
    expect(box.disabled).toBe(false);
    fireEvent.click(box);
    await waitFor(()=>expect(permissions.includes(codes[i])).toBe(true));
    await waitFor(()=>expect(box.disabled).toBe(false));
    fireEvent.click(box);
    await waitFor(()=>expect(permissions.includes(codes[i])).toBe(false));
  }
});

it('restores and saves multiple deal types and districts', async () => {
  const calls = setup('general_manager', ['scope.view', 'scope.edit']);
  fireEvent.click(await screen.findByRole('button', {name:/ویرایش/}));
  await screen.findByText('ساری — فرهنگ', {selector:'option'});
  const selected = (label: string) => {
    const control = screen.getByLabelText(label);
    const select = control.closest('label')?.querySelector('select');
    return Array.from(select?.selectedOptions ?? [], option => option.value);
  };
  expect(selected('انواع معامله')).toEqual(['10', '11']);
  expect(selected('محله‌ها')).toEqual(['20', '21']);
  fireEvent.click(screen.getByRole('button', {name:/ذخیره تغییرات/}));
  await waitFor(() => {
    const call = calls.find(({method}) => method === 'PATCH');
    expect(JSON.parse(String(call?.body))).toMatchObject({
      deal_type_ids: [10, 11],
      district_ids: [20, 21],
      city_ids: [],
    });
  });
});

it('requires cities before showing districts and removes selections from removed cities',async()=>{
  setup('general_manager',['scope.view','scope.create']);
  await screen.findByText('رنج آزمایشی');
  const district=screen.getByLabelText('محله‌ها') as HTMLButtonElement;
  expect(district.disabled).toBe(true);
  expect(screen.queryByText('ساری — معلم',{selector:'option'})).toBeNull();
  const city=screen.getByLabelText('شهرها').closest('label')!.querySelector('select')!;
  city.options[0].selected=true;fireEvent.change(city);
  expect((screen.getByLabelText('محله‌ها') as HTMLButtonElement).disabled).toBe(false);
  await screen.findByText('ساری — معلم',{selector:'option'});
  const districts=screen.getByLabelText('محله‌ها').closest('label')!.querySelector('select')!;
  districts.options[0].selected=true;fireEvent.change(districts);
  city.options[0].selected=false;fireEvent.change(city);
  expect(districts.options.length).toBe(0);
});

it('shows districts from multiple selected cities and saves only selected coverage',async()=>{
 const calls=setup('general_manager',['scope.view','scope.create'],false,true);
 await screen.findByText('رنج آزمایشی');
 const cities=screen.getByLabelText('شهرها').closest('label')!.querySelector('select')!;
 for(const option of cities.options) option.selected=true;
 fireEvent.change(cities);
 await screen.findByText('بابل — مرکزی',{selector:'option'});
 const districts=screen.getByLabelText('محله‌ها').closest('label')!.querySelector('select')!;
 expect(districts.options.length).toBe(3);
 districts.options[0].selected=true;fireEvent.change(districts);
 fireEvent.change(screen.getByLabelText('نام رنج'),{target:{value:'چندشهر آزمایشی'}});
 fireEvent.click(screen.getByRole('button',{name:/افزودن رنج/}));
 await waitFor(()=>expect(JSON.parse(String(calls.find(c=>c.method==='POST')?.body))).toMatchObject({city_ids:[],district_ids:[20]}));
});
