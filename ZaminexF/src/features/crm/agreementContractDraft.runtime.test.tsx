import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {PermissionProvider} from '../../shared/lib/permissions';
import {Deals} from './pages/DealsPage';
afterEach(()=>{cleanup();vi.unstubAllGlobals();window.history.replaceState({},'', '/');});
const grants=['deal.view','deal.manage','contract.manage','contract.view'];
function setup(permissions=grants,fail=false,extra: Record<string,unknown>={}){
  const navigate=vi.fn();
  const deal={id:700,version:1,stage:'NEGOTIATION',result_only:false,property_file_title:'ملک آزمایشی',inquiry_code:'آزمایشی',participants:[],...extra};
  const requests:{url:string;method:string;body?:unknown}[]=[];
  vi.stubGlobal('fetch',vi.fn(async(input:unknown,init?:RequestInit)=>{
    const url=String(input),method=init?.method||'GET';requests.push({url,method,body:init?.body?JSON.parse(String(init.body)):undefined});
    if(method==='POST' && url==='/crm/api/contracts/')return new Response(JSON.stringify({id:801,contract_number:'TEST-801'}));
    if(method==='POST')return new Response(JSON.stringify(fail?{detail:'ساخت پیش‌نویس آزمایشی ناموفق'}:{...deal,stage:'AGREED',version:2,contract_id:null}),{status:fail?400:200});
    return new Response(JSON.stringify(url.split('?')[0]==='/crm/api/deals/700/'?deal:{results:[deal],next:null}));
  }));
  render(<PermissionProvider permissions={permissions}><Deals csrfToken="" navigate={navigate} recordId="700"/></PermissionProvider>);
  return {navigate,requests};
}
it('records agreement independently without navigating to a contract',async()=>{
  const s=setup();const agree=await screen.findByRole('button',{name:'ثبت توافق'});
  fireEvent.change(screen.getByLabelText('توضیحات توافق'),{target:{value:'توافق آزمایشی'}});fireEvent.click(agree);
  await screen.findByText('توافق ثبت شد؛ ساخت قرارداد به مسئول مجاز ارجاع شد.');
  expect(s.navigate).not.toHaveBeenCalled();
  expect(s.requests.filter(r=>r.method==='POST')).toEqual([{url:'/crm/api/deals/700/succeed/',method:'POST',body:{version:1,result_only:false,result_notes:'توافق آزمایشی'}}]);
});
it('allows consultant agreement without contract creation permission',async()=>{
  const s=setup(['deal.view','deal.manage']);const button=await screen.findByRole('button',{name:'ثبت توافق'});
  expect((button as HTMLButtonElement).disabled).toBe(false);
  fireEvent.click(button);
  await waitFor(()=>expect(s.requests.filter(r=>r.method==='POST')).toHaveLength(1));
  expect(s.navigate).not.toHaveBeenCalled();
});
it('keeps the agreement note and server failure visible for retry',async()=>{
  const s=setup(grants,true);const agree=await screen.findByRole('button',{name:'ثبت توافق'});
  fireEvent.change(screen.getByLabelText('توضیحات توافق'),{target:{value:'پیش‌نویس حفظ شود'}});fireEvent.click(agree);
  await screen.findByText('ساخت پیش‌نویس آزمایشی ناموفق');
  expect((screen.getByLabelText('توضیحات توافق') as HTMLTextAreaElement).value).toBe('پیش‌نویس حفظ شود');
  expect(s.navigate).not.toHaveBeenCalled();
});
it('does not navigate into a contract page without view permission',async()=>{
  const s=setup(['deal.view','deal.manage','contract.manage']);fireEvent.click(await screen.findByRole('button',{name:'ثبت توافق'}));
  await screen.findByText('توافق ثبت شد؛ ساخت قرارداد به مسئول مجاز ارجاع شد.');expect(s.navigate).not.toHaveBeenCalled();
});

it('opens the related draft from a reloaded negotiation detail',async()=>{
  const s=setup(grants,false,{stage:'CONTRACT',contract_id:801,contract_number:'TEST-801'});
  fireEvent.click(await screen.findByRole('button',{name:'مشاهده قرارداد'}));
  expect(s.navigate).toHaveBeenCalledWith('crm-contracts',801);
});
it('hides contract navigation without contract view permission',async()=>{
  setup(['deal.view','deal.manage','contract.manage'],false,{stage:'CONTRACT',contract_id:801,contract_number:'TEST-801'});
  await screen.findByRole('heading',{name:'ملک آزمایشی'});
  expect(screen.queryByRole('button',{name:'مشاهده قرارداد'})).toBeNull();
});

it('creates a draft for this agreed deal and opens the returned contract',async()=>{
  const s=setup(grants,false,{stage:'AGREED',can_create_contract:true});
  fireEvent.click(await screen.findByRole('button',{name:'ساخت پیش‌نویس قرارداد'}));
  await waitFor(()=>expect(s.navigate).toHaveBeenCalledWith('crm-contracts',801));
  expect(s.requests.filter(r=>r.method==='POST')).toEqual([{url:'/crm/api/contracts/',method:'POST',body:{deal:700}}]);
});
it('shows the saved contract number on later visits instead of creating again',async()=>{
  const s=setup(grants,false,{stage:'CONTRACT',contract_id:801,contract_number:'TEST-801'});
  await screen.findByText('TEST-801');
  expect(screen.queryByRole('button',{name:'ساخت پیش‌نویس قرارداد'})).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'مشاهده قرارداد'}));
  expect(s.navigate).toHaveBeenCalledWith('crm-contracts',801);
});
it('does not offer draft creation when the server denies it',async()=>{
  setup(grants,false,{stage:'AGREED',can_create_contract:false});
  await screen.findByRole('region',{name:'قرارداد این مذاکره'});
  expect(screen.queryByRole('button',{name:'ساخت پیش‌نویس قرارداد'})).toBeNull();
});
