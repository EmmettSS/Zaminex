// @vitest-environment jsdom
import {afterEach,it,expect,vi} from 'vitest';
import {screen,fireEvent,within,cleanup,waitFor} from '@testing-library/react';
import {Contracts} from './pages/ContractsPage';
afterEach(()=>{cleanup();vi.unstubAllGlobals();window.history.replaceState({},"","/app/crm/contracts/");});
const rows=[{id:1,deal:1,inquiry:11,inquiry_code:'I-11',contact_name:'متقاضی اول',property_title:'ملک فروش',property_file_card:{imageUrl:'/media/properties/images/sale.png',title:'ملک فروش'},terms_schema:{fields:[{key:'sale_price',label:'ثمن معامله',type:'integer',required:true}]},deal_type_name:'فروش',contract_number:'C-1',status:'DRAFT',deal_type_version:10,terms_snapshot:{},general_terms_snapshot:{title:'بندهای فروش آزمایشی',body:'بند اول آزمایشی\nبند دوم آزمایشی'},version:1},{id:2,deal:2,inquiry:11,inquiry_code:'I-11',contact_name:'متقاضی اول',contract_number:'C-2',status:'FINALIZED',version:1},{id:3,deal:3,inquiry:12,inquiry_code:'I-12',contact_name:'متقاضی دوم',terms_schema:{fields:[{key:'deposit',label:'ودیعه',type:'integer',required:true},{key:'monthly_rent',label:'اجاره ماهانه',type:'integer',required:true}]},deal_type_name:'رهن و اجاره',contract_number:'C-3',status:'SIGNING',deal_type_version:20,terms_snapshot:{},version:1}];
function setup(id?:string){
 vi.stubGlobal('fetch',vi.fn(async input=>{
 const path=String(input).split('?')[0];
 const data=path==='/crm/api/contracts/1/'?rows[0]:{results:path==='/crm/api/contracts/'?rows:path==='/crm/api/deal-type-versions/'?[{id:10,terms_schema:{fields:[{key:'sale_price',label:'ثمن معامله',type:'integer',required:true}]}},{id:20,terms_schema:{fields:[{key:'deposit',label:'ودیعه',type:'integer',required:true},{key:'monthly_rent',label:'اجاره ماهانه',type:'integer',required:true}]}}]:[],next:null};
 return new Response(JSON.stringify(data));}));const navigate=vi.fn();render(<Contracts csrfToken="" navigate={navigate} role="admin" recordId={id}/>);return navigate;
}
it('groups contracts and keeps status filters local to each case',async()=>{
 setup();await screen.findByRole('button',{name:'مشاهده قرارداد C-1'});fireEvent.click(screen.getByRole('button',{name:'به تفکیک پرونده'}));
 const first=screen.getByRole('region',{name:'پرونده I-11'});const second=screen.getByRole('region',{name:'پرونده I-12'});
 fireEvent.click(within(first).getByRole('button',{name:/^قطعی/}));
 expect(screen.queryByRole('button',{name:'مشاهده قرارداد C-1'})).toBeNull();expect(within(first).getByRole('button',{name:'مشاهده قرارداد C-2'})).toBeTruthy();expect(within(second).getByRole('button',{name:'مشاهده قرارداد C-3'})).toBeTruthy();
});
it('shows an image, opens a dedicated contract view and preserves the list on return',async()=>{
 const navigate=setup();fireEvent.click(await screen.findByRole('button',{name:'مشاهده قرارداد C-1'}));
 expect(navigate).toHaveBeenLastCalledWith('crm-contracts',1);expect(screen.queryByRole('group',{name:'نمایش قراردادها'})).toBeNull();
 expect(screen.getByRole('heading',{name:'جزئیات قرارداد'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'بازگشت به قراردادها'}));expect(screen.getByRole('img',{name:'ملک فروش'})).toBeTruthy();
 expect(navigate).toHaveBeenLastCalledWith('crm-contracts');
});
it('uses separate existing financial fields for sale and rental contracts',async()=>{
 setup();fireEvent.click(await screen.findByRole('button',{name:'مشاهده قرارداد C-1'}));
 fireEvent.click(screen.getByRole('tab',{name:'شرایط مالی'}));
 expect(screen.getByLabelText('ثمن معامله')).toBeTruthy();expect(screen.queryByLabelText('ودیعه')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'بازگشت به قراردادها'}));fireEvent.click(screen.getByRole('button',{name:'مشاهده قرارداد C-3'}));
 fireEvent.click(screen.getByRole('tab',{name:'شرایط مالی'}));expect(screen.getByLabelText('ودیعه')).toBeTruthy();expect(screen.getByLabelText('اجاره ماهانه')).toBeTruthy();expect(screen.queryByLabelText('ثمن معامله')).toBeNull();
});

it('keeps automatic general terms in review and exposes the general terms tab',async()=>{
 setup();fireEvent.click(await screen.findByRole('button',{name:'مشاهده قرارداد C-1'}));
 expect(screen.getByRole('tab',{name:'بندهای عمومی'})).toBeTruthy();
 fireEvent.click(screen.getByRole('tab',{name:'بازبینی نهایی'}));
 fireEvent.click(screen.getByText('مشاهده متن کامل نسخه ذخیره‌شده'));
 expect(screen.getByText(/بند اول آزمایشی/)).toBeTruthy();
 expect(screen.queryByRole('tab',{name:'شرایط اختصاصی'})).toBeNull();
});

it('preserves the report date range in the request and lets the manager clear it',async()=>{
 window.history.replaceState({},"","/app/crm/contracts/?from=2026-10-01&to=2026-10-31");setup();
 await screen.findByRole('button',{name:'مشاهده قرارداد C-1'});
 const requested=()=> (fetch as any).mock.calls.map(([url]:any[])=>String(url)).filter((url:string)=>url.startsWith('/crm/api/contracts/'));
 expect(requested().some((url:string)=>url.includes('from=2026-10-01') && url.includes('to=2026-10-31'))).toBe(true);
 fireEvent.click(screen.getByRole('button',{name:'نمایش همه تاریخ‌ها'}));
 await waitFor(()=>expect(requested().at(-1)).not.toContain('from='));
});

it('offers separate specific terms and payment details and translates the family label',async()=>{
 setup();fireEvent.click(await screen.findByRole('button',{name:'مشاهده قرارداد C-1'}));
 fireEvent.click(screen.getByRole('tab',{name:'موضوع قرارداد'}));expect(screen.getByText('نوع قرارداد: فروش')).toBeTruthy();expect(screen.queryByText(/خانواده: SALE/)).toBeNull();
 fireEvent.click(screen.getByRole('tab',{name:'بندهای عمومی'}));expect(await screen.findByLabelText('متن بندهای عمومی قرارداد')).toBeTruthy();
 fireEvent.click(screen.getByRole('tab',{name:'شرایط مالی'}));expect(screen.getByLabelText('ثمن معامله')).toBeTruthy();expect(screen.getByLabelText('نحوه و شرایط پرداخت')).toBeTruthy();
});

it('copies listing proposals only after explicit review and preserves a saved contract amount',async()=>{
 const prior=rows[0].terms_snapshot;const defaults=(rows[0] as any).financial_defaults;
 (rows[0] as any).financial_defaults={sale_price:'2500000'};rows[0].terms_snapshot={};
 setup();fireEvent.click(await screen.findByRole('button',{name:'مشاهده قرارداد C-1'}));fireEvent.click(screen.getByRole('tab',{name:'شرایط مالی'}));
 expect((screen.getByLabelText('ثمن معامله') as HTMLInputElement).value).toBe('');
 fireEvent.click(screen.getByRole('button',{name:'استفاده از پیشنهاد عرضه پس از بررسی'}));
 expect((screen.getByLabelText('ثمن معامله') as HTMLInputElement).value).toBe('2500000');cleanup();
 rows[0].terms_snapshot={sale_price:'2200000'};setup();fireEvent.click(await screen.findByRole('button',{name:'مشاهده قرارداد C-1'}));fireEvent.click(screen.getByRole('tab',{name:'شرایط مالی'}));
 expect((screen.getByLabelText('ثمن معامله') as HTMLInputElement).value).toBe('2200000');
 rows[0].terms_snapshot=prior;(rows[0] as any).financial_defaults=defaults;
});

it('builds the editable subject from registration references without saving automatically',async()=>{
 const previous=rows[0].details_schema;
 rows[0].details_schema={version:1,family:'SALE',sections:[{key:'property',title:'ملک',fields:[{key:'title_type',label:'نوع سند',type:'text'},{key:'title_number',label:'شماره / شناسه سند',type:'text'}]}],party_fields:[],party_roles:{},payment_methods:{}};
 setup();fireEvent.click(await screen.findByRole('button',{name:'مشاهده قرارداد C-1'}));fireEvent.click(screen.getByRole('tab',{name:'موضوع قرارداد'}));
 expect(screen.queryByRole('tab',{name:'ملک و متعلقات'})).toBeNull();
 fireEvent.change(screen.getByLabelText('نوع سند'),{target:{value:'تک برگ'}});
 fireEvent.change(screen.getByLabelText('شماره / شناسه سند'),{target:{value:'۱۲'}});
 fireEvent.click(screen.getByRole('button',{name:'بازسازی متن از مشخصات ملک و سند'}));
 const text=screen.getByLabelText('متن موضوع قرارداد') as HTMLTextAreaElement;
 expect(text.value).toContain('شماره / شناسه سند ۱۲');expect(text.value).toContain('نوع سند تک برگ');rows[0].details_schema=previous;
 fireEvent.change(text,{target:{value:'متن ویرایش‌شده موضوع'}});expect(text.value).toBe('متن ویرایش‌شده موضوع');
 expect((fetch as any).mock.calls.some(([,init]:any[])=>init?.method==='POST')).toBe(false);
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
