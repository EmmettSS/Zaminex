// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen,waitFor,within} from '@testing-library/react';
import {useEffect,useState} from 'react';
import {DealTypes} from '../../features/crm/pages/DealTypesPage';
import {emptyBehavior} from '../../features/crm/lib/dealBehavior';
import {createGuardedPopState, pushAppHistory, requestAppNavigation} from './appNavigationGuard';
const version={id:10,deal_type:1,deal_type_name:'فروش',version_number:1,status:'PUBLISHED',updated_at:'t1',behavior_revision:1,behavior_snapshot:emptyBehavior(),required_roles:[],terms_schema:{fields:[{key:'amount',label:'مبلغ',type:'integer',required:false,definition_id:1}]}};
function Harness(){const [page,setPage]=useState('edit');useEffect(()=>{const pop=createGuardedPopState(()=>setPage(location.pathname==='/edit'?'edit':'other'));window.addEventListener('popstate',pop);return()=>window.removeEventListener('popstate',pop);},[]);return <><button onClick={()=>requestAppNavigation(()=>{pushAppHistory({},'/other');setPage('other');})}>ناوبری صفحه دیگر</button>{page==='edit'?<DealTypes csrfToken=""/>:<p>صفحه دیگر</p>}</>;}
function setup(){window.history.replaceState({},'', '/before');pushAppHistory({},'/edit');vi.stubGlobal('fetch',vi.fn(async(input:string)=>{const url=String(input);const body=url.includes('/usage/')?[{id:10,updated_at:'t1',has_been_used:false,can_edit_in_place:true,usage_counts:{property_files:0,history:0,inquiry_preferences:0,deals:0,contracts:0}}]:url.includes('/deal-type-versions/10/')?version:url.includes('deal-type-versions')?[version]:url.includes('/deal-types/')?[{id:1,displayName:'فروش',isActive:true}]:[];return new Response(JSON.stringify(body),{status:200,headers:{'Content-Type':'application/json'}});}));render(<Harness/>);}
async function dirty(){fireEvent.click(await screen.findByRole('button',{name:'مدیریت فروش'}));fireEvent.click(await screen.findByRole('button',{name:'ویرایش فرم'}));fireEvent.change(await screen.findByRole('textbox',{name:'راهنمای مبلغ'}),{target:{value:'حفظ شود'}});}
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('protects an actual app-owned page transition and confirms discard explicitly',async()=>{setup();await dirty();fireEvent.click(screen.getByRole('button',{name:'ناوبری صفحه دیگر'}));const dialog=screen.getByRole('dialog',{name:'تغییرهای ذخیره‌نشده'});fireEvent.click(within(dialog).getByRole('button',{name:'ادامه ویرایش'}));expect((screen.getByRole('textbox',{name:'راهنمای مبلغ'}) as HTMLTextAreaElement).value).toBe('حفظ شود');expect(location.pathname).toBe('/edit');fireEvent.click(screen.getByRole('button',{name:'ناوبری صفحه دیگر'}));fireEvent.click(screen.getByRole('button',{name:'کنارگذاشتن تغییرها و ادامه'}));expect(screen.getByText('صفحه دیگر')).toBeTruthy();expect(location.pathname).toBe('/other');});
it('restores Back while dirty and replays it only after confirmed discard',async()=>{setup();await dirty();window.history.back();const dialog=await screen.findByRole('dialog',{name:'تغییرهای ذخیره‌نشده'});await waitFor(()=>expect(location.pathname).toBe('/edit'));fireEvent.click(within(dialog).getByRole('button',{name:'ادامه ویرایش'}));expect((screen.getByRole('textbox',{name:'راهنمای مبلغ'}) as HTMLTextAreaElement).value).toBe('حفظ شود');window.history.back();await screen.findByRole('dialog',{name:'تغییرهای ذخیره‌نشده'});fireEvent.click(screen.getByRole('button',{name:'کنارگذاشتن تغییرها و ادامه'}));await screen.findByText('صفحه دیگر');expect(location.pathname).toBe('/before');});
it('guards notification navigation and unsaved inline field input before it reaches history',async()=>{
 const {openWorkPath}=await import('./notificationTarget');
 setup();await dirty();fireEvent.click(screen.getByRole('button',{name:'تعریف فیلد جدید'}));fireEvent.change(screen.getByRole('textbox',{name:'عنوان فارسی فیلد'}),{target:{value:'تعریف محلی حفظ شود'}});
 openWorkPath('/other');
 fireEvent.click(await screen.findByRole('button',{name:'ادامه ویرایش'}));
 expect(location.pathname).toBe('/edit');
 expect((screen.getByRole('textbox',{name:'عنوان فارسی فیلد'}) as HTMLInputElement).value).toBe('تعریف محلی حفظ شود');
 openWorkPath('/other');fireEvent.click(await screen.findByRole('button',{name:'کنارگذاشتن تغییرها و ادامه'}));
 expect(await screen.findByText('صفحه دیگر')).toBeTruthy();expect(location.pathname).toBe('/other');
});
it('restores the real history slot after query pushes and replacements, including multi-entry Back and Forward',async()=>{
 const {replaceAppHistory,listenForAppNavigation}=await import('./appNavigationGuard');
 window.history.replaceState({},'', '/start');
 pushAppHistory({},'/list?page=1');replaceAppHistory({},'/list?page=1&q=a');
 pushAppHistory(window.history.state,'/list?page=2');replaceAppHistory({},'/list?page=2&q=b');
 pushAppHistory({},'/edit');
 let proceed:(()=>void)|undefined;
 const apply=vi.fn();const pop=createGuardedPopState(apply);window.addEventListener('popstate',pop);
 const stop=listenForAppNavigation(action=>{proceed=action;});
 try {
  window.history.go(-2);
  await waitFor(()=>expect(proceed).toBeTruthy());
  await waitFor(()=>expect(location.pathname).toBe('/edit'));
  expect(apply).not.toHaveBeenCalled();
  proceed!();await waitFor(()=>expect(location.search).toBe('?page=1&q=a'));
  await waitFor(()=>expect(apply).toHaveBeenCalledTimes(1));
  proceed=undefined;window.history.go(2);
  await waitFor(()=>expect(proceed).toBeTruthy());
  await waitFor(()=>expect(location.search).toBe('?page=1&q=a'));
  proceed!();await waitFor(()=>expect(location.pathname).toBe('/edit'));
  await waitFor(()=>expect(apply).toHaveBeenCalledTimes(2));
 }finally{stop();window.removeEventListener('popstate',pop);}
});

import { renderWithPermissions as render } from "../testing/renderWithPermissions";
