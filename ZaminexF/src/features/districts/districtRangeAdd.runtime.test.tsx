// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PermissionProvider } from '../../shared/lib/permissions';
import { DistrictsPage } from './pages/DistrictsPage';
import { canRequestApi, setRequestAccess } from '../../shared/lib/requestPermissions';
afterEach(() => { cleanup(); setRequestAccess(null); vi.unstubAllGlobals(); });
const grants = ['basics.manage', 'scope.edit'];
const choices = [{ id: 11, name: 'رنج اول آزمایشی' }, { id: 12, name: 'رنج دوم آزمایشی' }];
function setup(permissions: string[] | null = grants, opts: { failChoices?: boolean; failSave?: boolean; single?: boolean } = {}) {
  const calls: {url: string; method: string; body?: Record<string, unknown>}[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input), method = init?.method || 'GET';
    calls.push({url, method, body: init?.body ? JSON.parse(String(init.body)) : undefined});
    if (url.includes('range_options')) return new Response(JSON.stringify(opts.failChoices ? {detail: 'خطای گزینه آزمایشی'} : opts.single ? choices.slice(0,1) : choices), {status: opts.failChoices ? 500 : 200});
    if (method === 'POST') return new Response(JSON.stringify(opts.failSave ? {detail: 'ثبت آزمایشی ناموفق'} : {id: 51, displayName: 'محله آزمایشی'}), {status: opts.failSave ? 400 : 201});
    if (url.includes('/cities/')) return new Response(JSON.stringify([{id: 21, displayName: 'شهر آزمایشی', isActive: true}]));
    return new Response('[]');
  }));
  const onChanged = vi.fn();
  const node = (p: string[] | null) => <PermissionProvider permissions={p}><DistrictsPage csrfToken="" onDistrictsChanged={onChanged} /></PermissionProvider>;
  const view = render(node(permissions));
  return {calls, onChanged, opts, revoke: () => view.rerender(node(['basics.manage']))};
}
async function form() {
  fireEvent.click(screen.getByRole('button', {name: 'محله‌ها'}));
  await waitFor(() => expect(document.querySelector('select[aria-label="شهر"] option[value="21"]')).toBeTruthy());
  fireEvent.change(document.querySelector('select[aria-label="شهر"]')!, {target:{value:'21'}});
  fireEvent.change(screen.getByPlaceholderText('نام محله را وارد کنید...'), {target:{value:'محله آزمایشی'}});
}
const toggle = () => fireEvent.click(screen.getByRole('checkbox', {name:'افزودن خودکار به رنج‌ها'}));
const save = () => {
  const confirm = screen.queryByRole('button', {name:'تأیید انتخاب‌ها'});
  if (confirm) fireEvent.click(confirm);
  fireEvent.click(screen.getByRole('button', {name:'افزودن', exact:true}));
};
const select = (name = 'رنج اول آزمایشی') => fireEvent.click(screen.getByRole('checkbox', {name}));
it('attaches selected ranges only once and resets the next submission', async () => {
  const s=setup(); await form(); expect(s.calls.some(c=>c.url.includes('range_options'))).toBe(false);
  toggle(); await screen.findByRole('checkbox',{name:'رنج اول آزمایشی'}); select(); select('رنج دوم آزمایشی'); save();
  await waitFor(()=>expect(s.onChanged).toHaveBeenCalledOnce());
  expect(s.calls.find(c=>c.method==='POST')?.body).toEqual({displayName:'محله آزمایشی',city:21,rangeIds:[11,12]});
  expect((screen.getByRole('checkbox',{name:'افزودن خودکار به رنج‌ها'}) as HTMLInputElement).checked).toBe(false);
  fireEvent.change(screen.getByPlaceholderText('نام محله را وارد کنید...'),{target:{value:'محله دوم آزمایشی'}}); save();
  await waitFor(()=>expect(s.calls.filter(c=>c.method==='POST')).toHaveLength(2));
  expect(s.calls.filter(c=>c.method==='POST')[1].body).not.toHaveProperty('rangeIds');
});
it('keeps ordinary create unchanged with no range options request',async()=>{
  const s=setup(); await form(); save(); await waitFor(()=>expect(s.onChanged).toHaveBeenCalledOnce());
  expect(s.calls.find(c=>c.method==='POST')?.body).not.toHaveProperty('rangeIds');
  expect(s.calls.some(c=>c.url.includes('range_options'))).toBe(false);
});
it.each([['basics.manage'], null])('hides range controls when missing or unknown permissions: %s', async p=>{
  const s=setup(p); await form(); expect(screen.queryByRole('checkbox',{name:'افزودن خودکار به رنج‌ها'})).toBeNull();
  expect(s.calls.some(c=>c.url.includes('range_options'))).toBe(false);
});
it('retries failed options and prevents save until a selection is made', async()=>{
  const s=setup(grants,{failChoices:true}); await form(); toggle(); await screen.findByRole('alert');
  expect((screen.getByRole('button',{name:'افزودن',exact:true}) as HTMLButtonElement).disabled).toBe(true);
  s.opts.failChoices=false; fireEvent.click(screen.getByRole('button',{name:'تلاش مجدد'}));
  await screen.findByRole('checkbox',{name:'رنج اول آزمایشی'});
  expect((screen.getByRole('button',{name:'افزودن',exact:true}) as HTMLButtonElement).disabled).toBe(true);
  select(); expect((screen.getByRole('button',{name:'افزودن',exact:true}) as HTMLButtonElement).disabled).toBe(false);
});
it('preserves draft and selection on save failure',async()=>{
  const s=setup(grants,{failSave:true}); await form(); toggle(); await screen.findByRole('checkbox',{name:'رنج اول آزمایشی'}); select(); save();
  await screen.findByText('ثبت آزمایشی ناموفق');
  expect((screen.getByPlaceholderText('نام محله را وارد کنید...') as HTMLInputElement).value).toBe('محله آزمایشی');
  fireEvent.click(screen.getByRole('button',{name:'ویرایش رنج‌ها'}));
  expect((screen.getByRole('checkbox',{name:'رنج اول آزمایشی'}) as HTMLInputElement).checked).toBe(true);
  s.opts.failSave=false; save(); await waitFor(()=>expect(s.onChanged).toHaveBeenCalledOnce());
});
it('removes stale selection after permission is revoked',async()=>{
  const s=setup(); await form(); toggle(); await screen.findByRole('checkbox',{name:'رنج اول آزمایشی'}); select(); s.revoke();
  expect(screen.queryByRole('checkbox',{name:'افزودن خودکار به رنج‌ها'})).toBeNull();
  save(); await waitFor(()=>expect(s.onChanged).toHaveBeenCalledOnce());
  expect(s.calls.find(c=>c.method==='POST')?.body).not.toHaveProperty('rangeIds');
});
it('uses the only eligible range without a redundant selector',async()=>{
  const s=setup(grants,{single:true}); await form(); toggle(); await screen.findByText('رنج اول آزمایشی');
  expect(screen.queryByRole('checkbox',{name:'رنج اول آزمایشی'})).toBeNull();
  save(); await waitFor(()=>expect(s.onChanged).toHaveBeenCalledOnce());
  expect(s.calls.find(c=>c.method==='POST')?.body?.rangeIds).toEqual([11]);
});

it('removes selection when toggled off before saving',async()=>{
  const s=setup(); await form(); toggle(); await screen.findByRole('checkbox',{name:'رنج اول آزمایشی'}); select(); fireEvent.click(screen.getByRole('button',{name:'تأیید انتخاب‌ها'})); toggle(); save();
  await waitFor(()=>expect(s.onChanged).toHaveBeenCalledOnce());
  expect(s.calls.find(c=>c.method==='POST')?.body).not.toHaveProperty('rangeIds');
});
it('clears choices when changing registration tab',async()=>{
  const s=setup(); await form(); toggle(); await screen.findByRole('checkbox',{name:'رنج اول آزمایشی'}); select();
  fireEvent.click(screen.getByRole('button',{name:'شهرها'})); await form(); save();
  await waitFor(()=>expect(s.onChanged).toHaveBeenCalledOnce());
  expect(s.calls.find(c=>c.method==='POST')?.body).not.toHaveProperty('rangeIds');
});
it('shows empty choices and allows opting out',async()=>{
  setup(); vi.stubGlobal('fetch',vi.fn(async(input:unknown)=>new Response(String(input).includes('range_options')?'[]':String(input).includes('/cities/')?'[{"id":21,"displayName":"شهر آزمایشی","isActive":true}]':'[]')));
  await form(); toggle(); await screen.findByText('رنج فعالی برای انتخاب در دسترس نیست.');
  expect((screen.getByRole('button',{name:'افزودن',exact:true}) as HTMLButtonElement).disabled).toBe(true);
  toggle(); expect((screen.getByRole('button',{name:'افزودن',exact:true}) as HTMLButtonElement).disabled).toBe(false);
});
it('disables opt-in, choices, name, city and tabs during save',async()=>{
  const s=setup(); await form(); toggle(); await screen.findByRole('checkbox',{name:'رنج اول آزمایشی'}); select();
  let finish: ((response: Response) => void) | undefined;
  vi.stubGlobal('fetch',vi.fn(()=>new Promise<Response>(resolve=>{finish=resolve;})));
  save();
  expect(screen.getByPlaceholderText('نام محله را وارد کنید...').matches(':disabled')).toBe(true);
  expect((screen.getByRole('checkbox',{name:'افزودن خودکار به رنج‌ها'}) as HTMLInputElement).disabled).toBe(true);
  expect((screen.getByRole('button',{name:'شهرها'}) as HTMLButtonElement).disabled).toBe(true);
  expect((document.querySelector('select[aria-label="شهر"]') as HTMLSelectElement).disabled).toBe(true);
  finish?.(new Response('{"detail":"ثبت آزمایشی ناموفق"}',{status:400}));
  await screen.findByText('ثبت آزمایشی ناموفق');
});

it('requires an explicit edit grant for the operation-specific choices request',()=>{
  const url='/basics/api/districts/range_options/';
  for(const permissions of [null, [], ['basics.manage']]) {
    setRequestAccess({authenticated:true,role:'general_manager',permissions});
    expect(canRequestApi(url)).toBe(false);
  }
  setRequestAccess({authenticated:true,role:'range_manager',permissions:['basics.manage','scope.edit']});
  expect(canRequestApi(url)).toBe(true);
});
