// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,screen,waitFor,within} from '@testing-library/react';
import {renderWithPermissions as render} from '../../shared/testing/renderWithPermissions';
import {InquiryRegisterPage} from './pages/InquiryRegisterPage';
const json=(value:unknown)=>new Response(JSON.stringify(value));
afterEach(()=>{cleanup();vi.unstubAllGlobals();localStorage.clear();});
it.each([false,true])('finishes introducing without unrelated contract reads, duplicate writes or misleading other cards: check display %s',async verifyDisplay=>{
 let finishPost!:(response:Response)=>void;
 let posted=false;
 const inquiry={id:61,code:'I-61',contact:5,contact_name:'متقاضی آزمایشی',assigned_to:7,lead_status:'ACCEPTED',acceptance_status:'ACCEPTED',stage:'matching',status:'ACTIVE',needs_confirmed_at:'2026-11-03',version:1,preferences:[],has_range_routes:true,routing_ready:true,can_create_introduction:true};
 const match={property_file_id:91,title:'فایل آزمایشی',matched:true,match_percent:100,reasons:[],blockers:[],already_introduced:false};
 const fetcher=vi.fn(async(input:unknown,init?:RequestInit)=>{
  const path=String(input).split('?')[0];
  if(init?.method==='POST'){
   if(path.endsWith('/introduce/')){posted=true;return new Promise<Response>(resolve=>{finishPost=resolve;});}
   return json({});
  }
  if(path.includes('registration-options'))return json({restricted:false,ranges:[]});
  if(path==='/crm/api/inquiries/61/')return json(inquiry);
  if(path.endsWith('/matches/'))return json([{...match,already_introduced:posted},{...match,property_file_id:92,title:'فایل دوم'}]);
  if(path==='/crm/api/introductions/')return json(posted?[{id:81,inquiry:61,property_file:91,status:'OPEN',customer_interest:'UNKNOWN',version:1}]:[]);
  if(path==='/crm/api/contracts/')return new Promise<Response>(()=>{});
  return json([]);
 });
 vi.stubGlobal('fetch',fetcher);
 render(<InquiryRegisterPage csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="7" recordId="61"/>);
 const introduce=await screen.findAllByRole('button',{name:'معرفی',exact:true});fireEvent.click(introduce[0]);
 const dialog=screen.getByRole('dialog',{name:'معرفی صریح فایل به متقاضی'});
 fireEvent.click(within(dialog).getByRole('checkbox'));
 const submit=within(dialog).getByRole('button',{name:'ثبت معرفی'});
 fireEvent.click(submit);fireEvent.click(submit);
 await waitFor(()=>expect(fetcher.mock.calls.filter(([url,init])=>init?.method==='POST'&&String(url).endsWith('/introduce/'))).toHaveLength(1));
 if(verifyDisplay){
  expect(screen.getAllByRole('button',{name:'در حال ثبت…'})).toHaveLength(2); // selected card and confirmation only
  expect((screen.getByRole('button',{name:'معرفی',exact:true}) as HTMLButtonElement).disabled).toBe(true);
 }
 await act(async()=>{finishPost(json({id:81}));});
 await waitFor(()=>expect(screen.queryByRole('dialog',{name:'معرفی صریح فایل به متقاضی'})).toBeNull());
 expect(fetcher.mock.calls.some(([url])=>String(url).startsWith('/crm/api/contracts/'))).toBe(true);
});
