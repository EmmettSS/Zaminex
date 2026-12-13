// @vitest-environment jsdom
import React, { Suspense } from 'react';
import { cleanup, render, waitFor, act } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import App from './App';
import { setRequestAccess } from '../shared/lib/requestPermissions';
import { subscribeToToasts } from '../shared/lib/utils';
vi.mock('../features/auth/Sidebar',()=>({Sidebar:()=>null}));
vi.mock('../features/auth/TopBar',()=>({TopBar:()=>null}));
vi.mock('../shared/lib/inboxRealtime',()=>({startInboxRealtime:()=>()=>{}}));
vi.mock('../shared/lib/appointmentReminders',()=>({startAppointmentReminders:()=>()=>{}}));
vi.mock('../features/profile/pages/MyProfilePage',()=>({MyProfilePage:()=> <div>profile</div>}));
afterEach(()=>{cleanup();setRequestAccess(null);vi.unstubAllGlobals();});
it('redirects an ungranted dashboard to profile without starting denied loaders or work-item refreshes',async()=>{
 window.history.replaceState({},'', '/app/consultant/dashboard/');
 vi.stubGlobal('matchMedia',()=>({matches:false,addEventListener(){},removeEventListener(){}}));
 const fetch=vi.fn(async (url:string)=>new Response(JSON.stringify(url.includes('/me/')?{permissions:[]} : url.includes('notifications')?{notifications:[]} : []),{headers:{'Content-Type':'application/json'}}));
 vi.stubGlobal('fetch',fetch);
 const listener=vi.fn(); const stop=subscribeToToasts(listener);listener.mockClear();
 render(<Suspense fallback="loading"><App initialData={{isAuthenticated:true,role:'consultant',permissions:[],userName:'آزمایشی',currentConsultantId:'1',initialPage:'dashboard',loginUrl:'/accounts/login/',logoutUrl:'/accounts/logout/',csrfToken:'',next:''}}/></Suspense>);
 await waitFor(()=>expect(window.location.pathname).toBe('/app/profile/'));
 await act(async()=>{window.dispatchEvent(new Event('work-items-changed'));});
 const urls=fetch.mock.calls.map(([url])=>url);
 for(const path of ['/tasks/api/','/followups/api/','/common/api/analytics/','/common/api/activity-log/','/crm/api/reviews/']) expect(urls.some(url=>url.startsWith(path))).toBe(false);
 expect(listener.mock.calls.filter(([message])=>message.type==='error')).toEqual([]);stop();
});
