// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,render,screen,waitFor} from '@testing-library/react';
import App from './App';
import {usePermissions} from '../shared/lib/permissions';
import {setRequestAccess} from '../shared/lib/requestPermissions';
const lifecycle=vi.hoisted(()=>({mounts:0,unmounts:0}));
vi.mock('../features/dashboard/OverdueWorkReminder',()=>({OverdueWorkReminder:({userId,role}:{userId:string;role:string})=>{
 const {permissions}=usePermissions();
 React.useEffect(()=>{lifecycle.mounts++;return()=>{lifecycle.unmounts++;};},[]);
 return <div data-testid="overdue-shell">{userId}:{role}:{permissions?.join(',')}</div>;
}}));
vi.mock('../features/auth/Sidebar',()=>({Sidebar:()=>null}));
vi.mock('../features/auth/TopBar',()=>({TopBar:()=>null}));
vi.mock('../shared/lib/inboxRealtime',()=>({startInboxRealtime:()=>()=>{}}));
vi.mock('../shared/lib/appointmentReminders',()=>({startAppointmentReminders:()=>()=>{}}));
vi.mock('../features/profile/pages/MyProfilePage',()=>({MyProfilePage:({page}:{page:string})=> <div>{page}</div>}));
afterEach(()=>{cleanup();setRequestAccess(null);vi.unstubAllGlobals();window.history.replaceState({},'','/');lifecycle.mounts=0;lifecycle.unmounts=0;});
it('mounts once under live permissions and survives page navigation; unauthenticated sessions have no reminder',async()=>{
 vi.stubGlobal('matchMedia',()=>({matches:false,addEventListener(){},removeEventListener(){}}));
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({results:[]}),{headers:{'Content-Type':'application/json'}})));
 window.history.replaceState({},'','/app/profile/');
 const initialData={isAuthenticated:true,role:'finance' as const,permissions:['task.view','task.manage'],userName:'آزمایشی',currentConsultantId:'1',initialPage:'my-profile',loginUrl:'/accounts/login/',logoutUrl:'/accounts/logout/',csrfToken:'',next:''};
 const view=render(<App initialData={initialData}/>);
 await waitFor(()=>expect(screen.getByTestId('overdue-shell').textContent).toBe('1:finance:task.view,task.manage'));
 act(()=>{window.history.pushState({},'','/app/profile/security/');window.dispatchEvent(new PopStateEvent('popstate'));});
 await waitFor(()=>expect(screen.getByText('my-profile-security')).toBeTruthy());
 expect(lifecycle.mounts).toBe(1);expect(lifecycle.unmounts).toBe(0);
 view.rerender(<App initialData={{...initialData,isAuthenticated:false}}/>);
 expect(screen.queryByTestId('overdue-shell')).toBeNull();expect(lifecycle.unmounts).toBe(1);
});
