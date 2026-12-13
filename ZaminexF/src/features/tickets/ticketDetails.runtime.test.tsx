// @vitest-environment jsdom
import React from 'react';
import {afterEach, expect, it, vi} from 'vitest';
import {act, cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {TicketsPage} from './pages/TicketsPage';
vi.mock('../../shared/lib/permissions',()=>({usePermissions:()=>({can:()=>true}),userRoleLabel:()=> 'کاربر'}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const props={role:'admin' as const,navigate:vi.fn(),csrfToken:'',currentUserId:'7'};
const sender={id:8,name:'محمد کرد',username:'sender'};
const recipient={id:7,name:'مدیر آزمایشی',username:'admin'};
const ticket=(id=1, type='PROPERTY')=>({id,ticketNumber:`T-${id}`,title:`آزمایشی ${id}`,ticketType:'REQUEST',status:'OPEN',statusLabel:'باز',priority:'NORMAL',priorityLabel:'عادی',replyCount:0,isUnread:false,createdBy:sender,recipients:[recipient],subject:{type,id:39,label:'موضوع آزمایشی',restricted:false},messages:[],tags:[]});
function mockApi(details:ReturnType<typeof ticket>, handler?:(url:string)=>Promise<Response>|undefined){
 vi.stubGlobal('fetch',vi.fn(async(input)=>{
  const url=String(input);const custom=handler?.(url);if(custom)return custom;
  if(url.includes('/tickets/api/tickets/?'))return Response.json({results:[ticket(1),ticket(2)],count:2});
  if(/\/tickets\/api\/tickets\/\d+\//.test(url))return Response.json(details);
  return Response.json([]);
 }));
}
it.each([
 ['PROPERTY','/app/properties/39/'],['PROPERTY_FILE','/app/property-files/39/'],
 ['LISTING','/app/property-files/39/'],['FOLLOWUP','/app/follow-ups/?followup=39'],
 ['TASK','/app/my-tasks/?task=39'],['TICKET','/app/tickets/received/39/'],
])('opens %s as the exact related record in a new tab',async(type,path)=>{
 mockApi(ticket(1,type));render(<TicketsPage {...props} page="tickets-all" initialTicketId="1"/>);
 const link=await screen.findByRole('link',{name:/مشاهده/});
 expect(link.getAttribute('href')).toBe(path);expect(link.getAttribute('target')).toBe('_blank');expect(link.getAttribute('rel')).toContain('noopener');
});
it.each([true,false])('does not link a restricted or deleted subject (%s)',async(restricted)=>{
 const detail=ticket();detail.subject={...detail.subject,restricted,id:null as unknown as number};
 mockApi(detail);render(<TicketsPage {...props} page="tickets-all" initialTicketId="1"/>);
 await screen.findByRole('heading',{name:'آزمایشی 1'});expect(screen.queryByRole('link',{name:/مشاهده/})).toBeNull();
});
it('shows ticket sender and recipient explicitly in list and details',async()=>{
 mockApi(ticket());render(<TicketsPage {...props} page="tickets-all" initialTicketId="1"/>);
 await screen.findByRole('heading',{name:'آزمایشی 1'});
 expect(screen.getAllByText('از: محمد کرد').length).toBeGreaterThan(1);
 expect(screen.getAllByText('به: مدیر آزمایشی').length).toBeGreaterThan(1);
});
it('ignores the old detail response after selecting another ticket',async()=>{
 let resolveFirst!:(value:Response)=>void;
 mockApi(ticket(2),(url)=>url.endsWith('/tickets/1/')?new Promise(resolve=>{resolveFirst=resolve;}):undefined);
 render(<TicketsPage {...props} page="tickets-all" initialTicketId="1"/>);
 await screen.findByText('T-2');await waitFor(()=>expect(resolveFirst).toBeTypeOf('function'));
 fireEvent.click(screen.getByText('T-2'));await screen.findByRole('heading',{name:'آزمایشی 2'});
 await act(async()=>resolveFirst(Response.json(ticket(1))));
 expect(screen.getByRole('heading',{name:'آزمایشی 2'})).toBeTruthy();expect(screen.queryByRole('heading',{name:'آزمایشی 1'})).toBeNull();
});
it('does not show the previous ticket when the next detail request fails',async()=>{
 mockApi(ticket(1),(url)=>url.endsWith('/tickets/2/')?Promise.resolve(Response.json({detail:'خطای آزمایشی'},{status:403})):undefined);
 render(<TicketsPage {...props} page="tickets-all" initialTicketId="1"/>);
 await screen.findByRole('heading',{name:'آزمایشی 1'});fireEvent.click(screen.getByText('T-2'));
 await waitFor(()=>expect(screen.queryByRole('heading',{name:'آزمایشی 1'})).toBeNull());
});
it('preserves an unsent reply when status refreshes the same ticket',async()=>{
 mockApi(ticket());render(<TicketsPage {...props} page="tickets-all" initialTicketId="1"/>);
 const input=await screen.findByPlaceholderText('پاسخ خود را بنویسید…');fireEvent.change(input,{target:{value:'پاسخ ذخیره‌نشده آزمایشی'}});
 fireEvent.click(screen.getByRole('button',{name:'بستن'}));
 await waitFor(()=>expect(screen.getByRole('button',{name:'ارسال پاسخ'}).hasAttribute('disabled')).toBe(false));
 expect((screen.getByPlaceholderText('پاسخ خود را بنویسید…') as HTMLTextAreaElement).value).toBe('پاسخ ذخیره‌نشده آزمایشی');
});
it('offers retry after detail loading fails, without showing another ticket',async()=>{
 let failed=true;
 mockApi(ticket(1),(url)=>url.endsWith('/tickets/1/')&&failed?Promise.resolve(Response.json({detail:'خطای آزمایشی دریافت'},{status:500})):undefined);
 render(<TicketsPage {...props} page="tickets-all" initialTicketId="1"/>);
 const retry=await screen.findByRole('button',{name:'تلاش دوباره'});
 expect(screen.queryByRole('heading',{name:'آزمایشی 1'})).toBeNull();failed=false;fireEvent.click(retry);
 expect(await screen.findByRole('heading',{name:'آزمایشی 1'})).toBeTruthy();
});
it('does not reopen the old ticket when its close operation finishes after switching',async()=>{
 let finishClose!:(value:Response)=>void;
 mockApi(ticket(2),(url)=>{
  if(url.endsWith('/tickets/1/close/'))return new Promise(resolve=>{finishClose=resolve;});
  if(url.endsWith('/tickets/1/'))return Promise.resolve(Response.json(ticket(1)));
 });
 render(<TicketsPage {...props} page="tickets-all" initialTicketId="1"/>);
 await screen.findByRole('heading',{name:'آزمایشی 1'});fireEvent.click(screen.getByRole('button',{name:'بستن'}));
 await waitFor(()=>expect(finishClose).toBeTypeOf('function'));fireEvent.click(screen.getByText('T-2'));
 await screen.findByRole('heading',{name:'آزمایشی 2'});await act(async()=>finishClose(Response.json({})));
 expect(screen.getByRole('heading',{name:'آزمایشی 2'})).toBeTruthy();
});
