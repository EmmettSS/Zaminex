// @vitest-environment jsdom
import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import AppRouter from './App';
import {listenForAppNavigation} from '../shared/lib/appNavigationGuard';
const posts:string[]=[];
const originalFetch=globalThis.fetch;
beforeEach(()=>{
 posts.length=0;
 globalThis.fetch=vi.fn(async(input,opts)=>{
  const url=String(input);
  if(url==='/common/api/navigation-usage/' && opts?.method==='POST') posts.push(JSON.parse(String(opts.body)).page);
  return new Response(JSON.stringify(url==='/common/api/navigation-usage/' ? {pages:[]} : {results:[]}),{status:200,headers:{'Content-Type':'application/json'}});
 }) as typeof fetch;
});
afterEach(()=>{cleanup();globalThis.fetch=originalFetch;window.history.replaceState({},'','/');vi.restoreAllMocks();});
function mount(path:string,permissions=['pipeline.view','ticket.view']){
 window.history.replaceState({},'',path);
 return render(<AppRouter initialData={{isAuthenticated:true,role:'range_manager',permissions,userName:'آزمایشی',currentConsultantId:'9',initialPage:'crm-pipelines',csrfToken:'fixture',loginUrl:'/accounts/login/',logoutUrl:'/accounts/logout/',next:''}}/>);
}
it('counts direct entry and confirmed history but skips a blocked sidebar navigation',async()=>{
 mount('/app/crm/pipelines/');
 await waitFor(()=>expect(posts).toEqual(['crm-pipelines']));
 const stop=listenForAppNavigation(()=>{});
 const sidebar=screen.getByRole('complementary');
 const ticket=within(sidebar).getByText('تیکت‌ها');
 fireEvent.click(ticket);
 await act(async()=>{});
 expect(posts).toEqual(['crm-pipelines']);
 stop();
 fireEvent.click(ticket);
 await waitFor(()=>expect(posts).toEqual(['crm-pipelines','tickets-received']));
 act(()=>{
  window.history.pushState({appNavigationConfirmed:true},'','/app/crm/pipelines/');
  window.dispatchEvent(new PopStateEvent('popstate',{state:{appNavigationConfirmed:true}}));
 });
 await waitFor(()=>expect(posts).toEqual(['crm-pipelines','tickets-received','crm-pipelines']));
});
it('does not record a denied direct route or record-specific landing',async()=>{
 const view=mount('/app/crm/pipelines/',[]);
 await waitFor(()=>expect(window.location.pathname).not.toBe('/app/crm/pipelines/'));
 expect(posts).not.toContain('crm-pipelines');
 view.unmount();posts.length=0;
 mount('/app/crm/inquiries/123/',['inquiry.view']);
 await act(async()=>{});
 expect(posts).not.toContain('crm-inquiries');
});
