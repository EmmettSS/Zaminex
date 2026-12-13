// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MyProfilePage } from './pages/MyProfilePage';
import { PermissionProvider } from '../../shared/lib/permissions';
afterEach(() => {cleanup();vi.unstubAllGlobals();});
const profile={full_name:'نام آزمایشی',mobile:'09111111111',branch:'شعبه واقعی آزمایشی',notes:'',user:{first_name:'نام',last_name:'آزمایشی',email:'test@example.test'}};
it.each([false,true])('core fields follow permission %s while biography remains writable',async granted=>{
 const fetcher=vi.fn(async (_url:unknown,init?:RequestInit)=>new Response(JSON.stringify(init?.method==='PATCH'?profile:profile)));
 vi.stubGlobal('fetch',fetcher);
 render(<PermissionProvider role="general_manager" permissions={granted?['profile.edit']:[]}><MyProfilePage page="my-profile-edit" role="general_manager" userName="آزمایشی" navigate={vi.fn()} districtsList={[]} /></PermissionProvider>);
 const mobile=await screen.findByDisplayValue('09111111111') as HTMLInputElement;
 expect(mobile.readOnly).toBe(!granted);
 expect((screen.getByDisplayValue('test@example.test') as HTMLInputElement).readOnly).toBe(!granted);
 expect(screen.getByDisplayValue('شعبه واقعی آزمایشی')).toBeTruthy();
 fireEvent.change(screen.getByRole('textbox',{name:'بیوگرافی'}),{target:{value:'بیو آزمایشی'}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره تغییرات'}));
 await waitFor(()=>expect(fetcher.mock.calls.some(([,init])=>init?.method==='PATCH')).toBe(true));
 const payload=JSON.parse(String(fetcher.mock.calls.find(([,init])=>init?.method==='PATCH')?.[1]?.body));
 expect(payload.notes).toBe('بیو آزمایشی');
 if(granted){expect(payload.branch).toBe(profile.branch);}else{expect(Object.keys(payload)).toEqual(['notes']);}
});

it.each([['2026-11-16', '۲۵ آبان ۱۴۰۵'], [null, '—']])('shows hired date %s in the Persian calendar', async (hired_at, expected) => {
 vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({...profile, hired_at}))));
 render(<PermissionProvider role="general_manager" permissions={[]}><MyProfilePage page="my-profile" role="general_manager" userName="آزمایشی" navigate={vi.fn()} districtsList={[]} /></PermissionProvider>);
 await screen.findAllByText(profile.full_name);
 await waitFor(() => expect(screen.getByText('تاریخ شروع همکاری').parentElement?.querySelector('p:last-child')?.textContent).toBe(expected));
});


it.each(['consultant', 'range_manager'] as const)('keeps %s read only even with profile.edit', async role => {
 const fetcher = vi.fn(async () => new Response(JSON.stringify(profile)));
 vi.stubGlobal('fetch', fetcher);
 const props = {role, userName:'آزمایشی', navigate:vi.fn(), districtsList:[]};
 const view = render(<PermissionProvider role={role} permissions={['profile.edit']}><MyProfilePage {...props} page="my-profile" /></PermissionProvider>);
 await screen.findAllByText(profile.full_name);
 expect(screen.queryByRole('button', {name:'ویرایش پروفایل'})).toBeNull();
 expect(screen.getByRole('button', {name:'تغییر رمز عبور'})).toBeTruthy();
 view.rerender(<PermissionProvider role={role} permissions={['profile.edit']}><MyProfilePage {...props} page="my-profile-edit" /></PermissionProvider>);
 expect(await screen.findByText(/پروفایل شما فقط قابل مشاهده است/)).toBeTruthy();
 expect(screen.queryByRole('button', {name:'ذخیره تغییرات'})).toBeNull();
 expect(fetcher.mock.calls.every(args => args.length === 1 || (args[1] as RequestInit)?.method !== 'PATCH')).toBe(true);
});

it('shows profile change history with actor and old/new values', async () => {
 vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({...profile, profile_history:[{id:1, actor:'مدیر آزمایشی', created_at:'2026-11-23T10:00:00Z', changes:[{field:'first_name',label:'نام',old:'قبلی',new:'تازه'}]}]}))));
 render(<PermissionProvider role="general_manager" permissions={['profile.edit']}><MyProfilePage page="my-profile" role="general_manager" userName="آزمایشی" navigate={vi.fn()} districtsList={[]} /></PermissionProvider>);
 expect(await screen.findByText(/نام: قبلی ← تازه/)).toBeTruthy();
 expect(screen.getByText(/مدیر آزمایشی/)).toBeTruthy();
});
