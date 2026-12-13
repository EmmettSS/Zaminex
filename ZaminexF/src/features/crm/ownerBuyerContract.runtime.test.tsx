// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {Contracts} from './pages/ContractsPage';
import {emptyBehavior} from './lib/dealBehavior';
import type {ContractRecord} from './lib/commercialDomain';

afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('uses only actual parties and refreshed transfer shares when saving content after a buyout',async()=>{
 const behavior={...emptyBehavior(),roles:[
  {code:'SELLER',label:'فروشنده',group:'supplier',source:'owners',minimum:1,maximum:null,required_at:'contract',signature:true,locked:true,allow_multiple_groups:false,required_fields:[]},
  {code:'BUYER',label:'خریدار',group:'applicant',source:'inquiry',minimum:1,maximum:null,required_at:'contract',signature:true,locked:false,allow_multiple_groups:false,required_fields:[]},
 ],ownership:{enabled:true,from_roles:['SELLER'],to_roles:['BUYER'],require_positive:true}} as ContractRecord['behavior'];
 let current:ContractRecord={id:1,deal:2,contract_number:'C-OWNER',display_name:'خرید سهم شریک آزمایشی',status:'DRAFT',version:1,behavior,
  details_schema:{version:2,sections:[],party_fields:[{key:'full_name',label:'نام',type:'text'},{key:'share',label:'سهم',type:'text'}],party_roles:{SELLER:'فروشنده',BUYER:'خریدار'},fixed_roles:['SELLER'],editable_roles:['BUYER'],payment_methods:{}},
  contract_details:{ownership_share:'100٪'},terms_schema:{fields:[]},terms_snapshot:{},
  parties:[{id:10,contact:1,contact_name:'شریک آزمایشی',party_role:'SELLER',signature_status:'PENDING',identity_snapshot:{full_name:'شریک آزمایشی',share:'60٪'}},
   {id:11,contact:2,contact_name:'مالک خریدار آزمایشی',party_role:'SELLER',signature_status:'PENDING',identity_snapshot:{full_name:'مالک خریدار آزمایشی',share:'40٪'}},
   {id:20,contact:2,contact_name:'مالک خریدار آزمایشی',party_role:'BUYER',signature_status:'PENDING',identity_snapshot:{full_name:'مالک خریدار آزمایشی'}}],
  ownership:{transfers:[],before:[{contact:1,name:'شریک آزمایشی',share_percent:'60'},{contact:2,name:'مالک خریدار آزمایشی',share_percent:'40'}],after:[],ready:false,error:''}};
 const fetcher=vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{
  const url=String(input).split('?')[0];let result:unknown={results:[],next:null};
  if(url==='/crm/api/contracts/')result={results:[current],next:null};
  if(url==='/crm/api/contracts/1/')result=current;
  if(url==='/crm/api/contracts/1/ownership-plan/'){
   current={...current,version:2,contract_details:{ownership_share:'60٪'},parties:current.parties!.filter(p=>p.id!==11).map(p=>({...p,identity_snapshot:{...p.identity_snapshot,share:'60٪'}})),ownership:{...current.ownership!,ready:true,transfers:JSON.parse(String(init?.body)).transfers}};result=current;
  }
  if(url==='/crm/api/contracts/1/save_content/')result={...current,version:3};
  return new Response(JSON.stringify(result));
 });
 vi.stubGlobal('fetch',fetcher);
 render(<Contracts csrfToken="" navigate={vi.fn()} role="admin" recordId="1"/>);
 await screen.findByRole('heading',{name:'خرید سهم شریک آزمایشی'});
 fireEvent.click(screen.getByRole('tab',{name:'مالکیت‌ها'}));
 fireEvent.change(document.querySelector('select[aria-label="انتقال‌دهنده ۱"]')!,{target:{value:'10'}});
 fireEvent.change(screen.getByLabelText('درصد انتقال از کل ملک ۱'),{target:{value:'60'}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره درصدهای انتقال'}));
 await screen.findByText('درصدهای انتقال ذخیره شد؛ مالکیت با قطعی‌سازی فروش منتقل می‌شود.');
 fireEvent.click(screen.getByRole('tab',{name:'موضوع قرارداد'}));
 fireEvent.click(screen.getByRole('button',{name:'ذخیره موضوع و مشخصات ثبتی'}));
 await waitFor(()=>expect(fetcher.mock.calls.some(([url])=>String(url).endsWith('/save_content/'))).toBe(true));
 const call=fetcher.mock.calls.find(([url])=>String(url).endsWith('/save_content/'))!;
 const body=JSON.parse(String(call[1]?.body));
 expect(body.party_details.map((p:{id:number})=>p.id)).toEqual([10,20]);
 expect(body.party_details[1].identity.share).toBe('60٪');
 expect(body.contract_details.ownership_share).toBe('60٪');
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
