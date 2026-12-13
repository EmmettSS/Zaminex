// @vitest-environment jsdom
import {afterEach,it,expect,vi} from 'vitest';
import {screen,fireEvent,within,cleanup,waitFor,act} from '@testing-library/react';
import {Contracts} from './pages/ContractsPage';
import {ContractTemplatesManager} from './components/ContractTemplatesManager';
import {ContractReview} from './components/ContractReview';
import {emptyBehavior} from './lib/dealBehavior';
import type {ContractRecord} from './lib/commercialDomain';
afterEach(()=>{cleanup();vi.unstubAllGlobals();window.history.replaceState({},'','/app/crm/contracts/');});
const schema={required_roles:['TENANT','LANDLORD'],fixed_roles:['LANDLORD'],editable_roles:['TENANT'],default_add_role:'TENANT',default_owner_role:'LANDLORD',version:1,family:'RENT',sections:[{key:'property',title:'مشخصات ملک و سند',fields:[{key:'address',label:'نشانی کامل',type:'textarea'},{key:'floor',label:'طبقه',type:'integer'},{key:'postal_code',label:'کدپستی',type:'postal'},{key:'title_number',label:'شماره / شناسه سند',type:'text'},{key:'title_type',label:'نوع سند',type:'text'}]},{key:'amenities',title:'متعلقات و حقوق وابسته',fields:[{key:'parking',label:'شماره پارکینگ',type:'text'}]},{key:'transaction',title:'شرایط رهن و اجاره',fields:[{key:'rent_start',label:'شروع اجاره',type:'date'},{key:'deposit_return',label:'شرایط استرداد ودیعه',type:'textarea'}]},{key:'dates',title:'تاریخ‌ها و تعهدات',fields:[{key:'handover_date',label:'تاریخ تحویل ملک',type:'date'}]}],party_fields:[{key:'full_name',label:'نام شخص',type:'text'},{key:'share',label:'سهم شخص',type:'text'}],party_roles:{LANDLORD:'موجر'},payment_methods:{CHECK:'چک',TRANSFER:'واریز بانکی'}};
function switchTab(name:string){
 fireEvent.click(screen.getByRole('tab',{name}));
 const proceed=screen.queryByRole('button',{name:'ادامه بدون ذخیره'});
 if(proceed)fireEvent.click(proceed);
}
function record():ContractRecord{return {id:1,deal:2,contract_number:'C-1',display_name:'نام مشترک',status:'DRAFT',version:1,behavior:emptyBehavior(),deal_type_name:'اجاره',details_schema:schema,contract_details:{address:'نشانی ذخیره‌شده',floor:'0'},subject_text:'موضوع ذخیره‌شده',general_terms_snapshot:{title:'عمومی اجاره',body:'متن ثابت'},terms_schema:{fields:[{key:'deposit',label:'ودیعه',type:'integer',required:true}]},terms_snapshot:{deposit:'1000'},payment_schedule:[{title:'ودیعه','amount':'1000',due_date:'2026-12-01',method:'TRANSFER'}],parties:[{id:3,contact:4,contact_name:'مالک',party_role:'LANDLORD',signature_status:'PENDING',identity_snapshot:{full_name:'مالک',share:'سه دانگ'}}]};}
function setup(initial=record()){
 let current=initial;
 const fetcher=vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{
 const url=String(input).split('?')[0];let data:unknown={results:[],next:null};
 if(url==='/crm/api/contracts/')data={results:[current],next:null};
 if(url==='/crm/api/contracts/1/')data=current;
 if(url==='/crm/api/contracts/1/save_content/'){
 const body=JSON.parse(String(init?.body));current={...current,...body,content_documents:{...current.content_documents,...body.content_documents},general_terms_snapshot:body.general_terms||current.general_terms_snapshot,version:current.version+1};data=current;
 }
 if(url==='/crm/api/contracts/1/save_terms/'){
 const body=JSON.parse(String(init?.body));current={...current,terms_snapshot:body.terms,payment_terms:body.payment_terms,version:current.version+1};data=current;
 }
 return new Response(JSON.stringify(data));});vi.stubGlobal('fetch',fetcher);
 render(<Contracts csrfToken="" navigate={vi.fn()} role="admin" recordId="1"/>);return fetcher;
}
it('renders the server family form and saves property and identities without losing unsaved money',async()=>{
 const fetcher=setup();await screen.findByRole('heading',{name:'نام مشترک'});
 expect(screen.getByRole('note').textContent).toContain('راهنمای تکمیل قرارداد');
 switchTab('شرایط مالی');
 fireEvent.change(screen.getByLabelText('ودیعه'),{target:{value:'9000'}});
 switchTab('موضوع قرارداد');
 fireEvent.change(screen.getByLabelText('شماره / شناسه سند'),{target:{value:'۱۲۳'}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره موضوع و مشخصات ثبتی'}));
 await waitFor(()=>expect(fetcher.mock.calls.some(([url])=>String(url).endsWith('/save_content/'))).toBe(true));
 await screen.findByText('اطلاعات و متن قرارداد ذخیره شد.');
 const body=JSON.parse(String(fetcher.mock.calls.find(([url])=>String(url).endsWith('/save_content/'))?.[1]?.body));
 expect(body.general_terms).toBeUndefined();expect(body.contract_details.address).toBe('نشانی ذخیره‌شده');expect(body.contract_details.title_number).toBe('۱۲۳');expect(body.payment_schedule).toBeUndefined();expect(body.party_details[0].identity.share).toBe('سه دانگ');
 switchTab('شرایط مالی');
 expect((screen.getByLabelText('ودیعه') as HTMLInputElement).value).toBe('9000');
 fireEvent.click(screen.getByRole('button',{name:'ذخیرهٔ شرایط مالی'}));
 await screen.findByText('شرایط قرارداد ذخیره شد.');
 switchTab('موضوع قرارداد');expect((screen.getByLabelText('شماره / شناسه سند') as HTMLInputElement).value).toBe('۱۲۳');
});
it('replaces transaction and specific forms with editable general terms and blocks signing with a draft',async()=>{
 setup();await screen.findByRole('heading',{name:'نام مشترک'});
 expect(screen.queryByRole('tab',{name:'شرایط نوع معامله'})).toBeNull();
 expect(screen.queryByRole('tab',{name:'شرایط اختصاصی'})).toBeNull();
 const tabs=screen.getAllByRole('tab').map(tab=>tab.textContent);
 expect(tabs.indexOf('شرایط مالی')).toBe(tabs.indexOf('موضوع قرارداد')+1);
 switchTab('بندهای عمومی');
 const editor=await screen.findByLabelText('متن بندهای عمومی قرارداد',undefined,{timeout:5000});
 await act(async()=>{(editor as any).editor.commands.setContent('<p>بند اصلاح‌شده</p>');});
 switchTab('بازبینی نهایی');
 expect((screen.getByRole('button',{name:'ثبت امضای دستی'}) as HTMLButtonElement).disabled).toBe(true);
 expect((screen.getByRole('button',{name:'چاپ قرارداد با سربرگ'}) as HTMLButtonElement).disabled).toBe(true);
});
it('locks all new fields and payments after a signature',async()=>{
 const row=record();row.parties![0].signature_status='SIGNED';setup(row);await screen.findByRole('heading',{name:'نام مشترک'});
 switchTab('موضوع قرارداد');expect(screen.queryByLabelText('نشانی کامل')).toBeNull();expect(screen.queryByRole('tab',{name:'ملک و متعلقات'})).toBeNull();
 switchTab('شرایط مالی');expect(screen.queryByRole('button',{name:'افزودن پرداخت'})).toBeNull();expect(screen.queryByRole('heading',{name:'برنامه پرداخت‌ها'})).toBeNull();
});
it('renders saved contract details for print without the shared display label or executable markup',()=>{
 const row=record();row.subject_text='<script>alert(1)</script>';render(<ContractReview contract={row}/>);
 expect(screen.getByText('نشانی کامل: نشانی ذخیره‌شده')).toBeTruthy();expect(screen.getByText('<script>alert(1)</script>')).toBeTruthy();
 expect(document.querySelector('script')).toBeNull();expect(screen.queryByText('نام مشترک')).toBeNull();
});
it('edits general templates in the GM panel through the template API',async()=>{
 let template={id:9,deal_type:1,deal_type_name:'اجاره',title:'عمومی اجاره',body:'بند قبلی',is_active:true,default_title:'متن پایه اجاره',default_body:'بند عمومی پایه'};
 const fetcher=vi.fn(async(url:RequestInfo|URL,init?:RequestInit)=>{if(init?.method==='PATCH'){template={...template,...JSON.parse(String(init.body))};return new Response(JSON.stringify(template));}return new Response(JSON.stringify([template]));});vi.stubGlobal('fetch',fetcher);
 render(<ContractTemplatesManager csrfToken="" onClose={vi.fn()} onSaved={vi.fn()}/>);
 const body=await screen.findByLabelText('متن الگوی عمومی');await waitFor(()=>expect(body.textContent).toBe('بند قبلی'));
 await act(async()=>{(body as any).editor.commands.setContent('<p><strong>بند اصلاح‌شده</strong></p>');});fireEvent.click(screen.getByRole('button',{name:'ذخیره الگوی عمومی'}));
 await screen.findByText('الگوی عمومی ذخیره شد؛ متن قراردادهای قبلی تغییر نکرد.');
 expect(fetcher.mock.calls.some(([url,init])=>String(url)==='/crm/api/contract-templates/9/' && init?.method==='PATCH')).toBe(true);
 expect(within(screen.getByRole('dialog')).queryByRole('link')).toBeNull();
});

it('asks before discarding a draft when returning to the contract list',async()=>{
 setup();await screen.findByRole('heading',{name:'نام مشترک'});
 switchTab('موضوع قرارداد');
 fireEvent.change(screen.getByLabelText('متن موضوع قرارداد'),{target:{value:'موضوع در حال ویرایش'}});
 fireEvent.click(screen.getByRole('button',{name:'بازگشت به قراردادها'}));
 expect(screen.getByRole('dialog',{name:'تغییرات قرارداد ذخیره نشده‌اند'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'بازگشت به فرم'}));
 expect((screen.getByLabelText('متن موضوع قرارداد') as HTMLTextAreaElement).value).toBe('موضوع در حال ویرایش');
});

it('marks the changed tab, asks before switching, and keeps the draft when continuing without saving',async()=>{
 setup();await screen.findByRole('heading',{name:'نام مشترک'});
 fireEvent.click(screen.getByRole('tab',{name:'موضوع قرارداد'}));
 fireEvent.change(screen.getByLabelText('متن موضوع قرارداد'),{target:{value:'موضوع تازه'}});
 expect(within(screen.getByRole('tab',{name:'موضوع قرارداد'})).getByRole('img',{name:'ذخیره‌نشده'})).toBeTruthy();
 fireEvent.click(screen.getByRole('tab',{name:'شرایط مالی'}));
 expect(screen.getByRole('dialog',{name:'ذخیره تغییرات این تب؟'})).toBeTruthy();
 expect(screen.getByRole('tab',{name:'موضوع قرارداد'}).getAttribute('aria-selected')).toBe('true');
 fireEvent.click(screen.getByRole('button',{name:'ماندن در تب'}));
 expect(screen.queryByRole('dialog')).toBeNull();
 fireEvent.click(screen.getByRole('tab',{name:'شرایط مالی'}));fireEvent.click(screen.getByRole('button',{name:'ادامه بدون ذخیره'}));
 expect(screen.getByRole('tab',{name:'شرایط مالی'}).getAttribute('aria-selected')).toBe('true');
 expect(within(screen.getByRole('tab',{name:'موضوع قرارداد'})).getByRole('img',{name:'ذخیره‌نشده'})).toBeTruthy();
 fireEvent.click(screen.getByRole('tab',{name:'موضوع قرارداد'}));
 expect((screen.getByLabelText('متن موضوع قرارداد') as HTMLTextAreaElement).value).toBe('موضوع تازه');
});
it('saves before switching and clears the indicator only after success',async()=>{
 const fetcher=setup();await screen.findByRole('heading',{name:'نام مشترک'});
 fireEvent.click(screen.getByRole('tab',{name:'موضوع قرارداد'}));fireEvent.change(screen.getByLabelText('متن موضوع قرارداد'),{target:{value:'موضوع ثبت‌شده تازه'}});
 fireEvent.click(screen.getByRole('tab',{name:'شرایط مالی'}));fireEvent.click(screen.getByRole('button',{name:'ذخیره و ادامه'}));
 await waitFor(()=>expect(screen.getByRole('tab',{name:'شرایط مالی'}).getAttribute('aria-selected')).toBe('true'));
 expect(screen.queryByRole('dialog')).toBeNull();expect(within(screen.getByRole('tab',{name:'موضوع قرارداد'})).queryByRole('img',{name:'ذخیره‌نشده'})).toBeNull();
 expect(fetcher.mock.calls.some(([url,init])=>String(url).endsWith('/save_content/') && JSON.parse(String(init?.body)).subject_text==='موضوع ثبت‌شده تازه')).toBe(true);
});
it('saves money and supplementary financial details before leaving the financial tab',async()=>{
 const row=record();row.details_schema={...schema,family:'PRE_SALE',sections:[...schema.sections,{key:'financial',title:'اطلاعات مالی تکمیلی معامله',fields:[{key:'presale_total_price',label:'بهای کل پیش‌فروش (تومان)',type:'integer',unit:'تومان'}]}]};
 const fetcher=setup(row);await screen.findByRole('heading',{name:'نام مشترک'});
 fireEvent.click(screen.getByRole('tab',{name:'شرایط مالی'}));fireEvent.change(screen.getByLabelText('ودیعه'),{target:{value:'3000'}});fireEvent.change(screen.getByLabelText('بهای کل پیش‌فروش (تومان)'),{target:{value:'2000'}});
 fireEvent.click(screen.getByRole('tab',{name:'بازبینی نهایی'}));fireEvent.click(screen.getByRole('button',{name:'ذخیره و ادامه'}));
 await waitFor(()=>expect(screen.getByRole('tab',{name:'بازبینی نهایی'}).getAttribute('aria-selected')).toBe('true'));
 const calls=fetcher.mock.calls.filter(([url,init])=>init?.method==='POST' && /save_(content|terms)/.test(String(url)));
 expect(calls.length).toBe(2);expect(JSON.parse(String(calls[1][1]?.body)).version).toBe(2);
 expect(within(screen.getByRole('tab',{name:'شرایط مالی'})).queryByRole('img',{name:'ذخیره‌نشده'})).toBeNull();
});
it('keeps the current tab and draft when saving fails',async()=>{
 const fetcher=setup();await screen.findByRole('heading',{name:'نام مشترک'});
 const original=fetcher.getMockImplementation()!;
 fetcher.mockImplementation(async(input,init)=>String(input).endsWith('/save_content/')?new Response(JSON.stringify({detail:'خطای آزمایشی ذخیره'}),{status:400}):original(input,init));
 fireEvent.click(screen.getByRole('tab',{name:'موضوع قرارداد'}));fireEvent.change(screen.getByLabelText('متن موضوع قرارداد'),{target:{value:'متن حفظ‌شده'}});
 fireEvent.click(screen.getByRole('tab',{name:'شرایط مالی'}));fireEvent.click(screen.getByRole('button',{name:'ذخیره و ادامه'}));
 expect(await screen.findAllByText('خطای آزمایشی ذخیره')).not.toHaveLength(0);
 expect(screen.getByRole('dialog')).toBeTruthy();
 expect(screen.getByRole('tab',{name:'موضوع قرارداد'}).getAttribute('aria-selected')).toBe('true');
 expect((screen.getByLabelText('متن موضوع قرارداد') as HTMLTextAreaElement).value).toBe('متن حفظ‌شده');
 expect(within(screen.getByRole('tab',{name:'موضوع قرارداد'})).getByRole('img',{name:'ذخیره‌نشده'})).toBeTruthy();
});

it('validates money before writing any financial-tab changes',async()=>{
 const fetcher=setup();await screen.findByRole('heading',{name:'نام مشترک'});
 fireEvent.click(screen.getByRole('tab',{name:'شرایط مالی'}));fireEvent.change(screen.getByLabelText('ودیعه'),{target:{value:'نامعتبر'}});fireEvent.change(screen.getByLabelText('نحوه و شرایط پرداخت'),{target:{value:'توضیح پرداخت'}});
 fireEvent.click(screen.getByRole('tab',{name:'بازبینی نهایی'}));fireEvent.click(screen.getByRole('button',{name:'ذخیره و ادامه'}));
 expect(await screen.findAllByText('شرایط مالی کامل نیست؛ موارد ناقص را اصلاح کنید.')).not.toHaveLength(0);
 expect(screen.getByRole('dialog')).toBeTruthy();
 expect(fetcher.mock.calls.some(([,init])=>init?.method==='POST')).toBe(false);
 expect(screen.getByRole('tab',{name:'شرایط مالی'}).getAttribute('aria-selected')).toBe('true');
});
it('offers saving before leaving contract details',async()=>{
 const fetcher=setup();await screen.findByRole('heading',{name:'نام مشترک'});
 fireEvent.click(screen.getByRole('tab',{name:'موضوع قرارداد'}));fireEvent.change(screen.getByLabelText('متن موضوع قرارداد'),{target:{value:'موضوع پیش از خروج'}});
 fireEvent.click(screen.getByRole('button',{name:'بازگشت به قراردادها'}));fireEvent.click(screen.getByRole('button',{name:'ذخیره و خروج'}));
 await screen.findByRole('button',{name:'مشاهده قرارداد C-1'});
 expect(fetcher.mock.calls.some(([url,init])=>String(url).endsWith('/save_content/') && JSON.parse(String(init?.body)).subject_text==='موضوع پیش از خروج')).toBe(true);
});

it('removes payment entry from the financial form and preserves existing schedules in review',async()=>{
 setup();await screen.findByRole('heading',{name:'نام مشترک'});fireEvent.click(screen.getByRole('tab',{name:'شرایط مالی'}));
 expect(screen.queryByRole('button',{name:'افزودن پرداخت'})).toBeNull();expect(screen.queryByRole('heading',{name:'برنامه پرداخت‌ها'})).toBeNull();
 expect(screen.getByLabelText('ودیعه')).toBeTruthy();expect(screen.getByLabelText('نحوه و شرایط پرداخت')).toBeTruthy();
 fireEvent.click(screen.getByRole('tab',{name:'بازبینی نهایی'}));fireEvent.click(screen.getByText('مشاهده متن کامل نسخه ذخیره‌شده'));
 expect(screen.getByRole('heading',{name:'برنامه پرداخت‌ها'})).toBeTruthy();expect(screen.getByText('واریز بانکی')).toBeTruthy();
});
it('edits person identity and contract share in a modal and discards cancellation',async()=>{
 const initial=record();initial.parties![0].party_role='BUYER';const fetcher=setup(initial);await screen.findByRole('heading',{name:'نام مشترک'});switchTab('طرفین');
 expect(screen.queryByLabelText('نام شخص')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'ویرایش مشخصات'}));
 fireEvent.change(screen.getByLabelText('نام شخص'),{target:{value:'نام انصرافی'}});
 fireEvent.click(screen.getByRole('button',{name:'انصراف'}));
 expect(fetcher.mock.calls.some(([url])=>String(url).endsWith('/save_content/'))).toBe(false);
 fireEvent.click(screen.getByRole('button',{name:'ویرایش مشخصات'}));
 expect((screen.getByLabelText('نام شخص') as HTMLInputElement).value).toBe('مالک');
 fireEvent.change(screen.getByLabelText('نام شخص'),{target:{value:'نام اصلاح‌شده'}});
 fireEvent.change(screen.getByLabelText('سهم شخص'),{target:{value:'شش دانگ'}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره مشخصات شخص'}));
 await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
 const call=fetcher.mock.calls.find(([url])=>String(url).endsWith('/save_content/'));
 expect(JSON.parse(String(call?.[1]?.body)).party_details).toEqual([{id:3,identity:{full_name:'نام اصلاح‌شده',share:'شش دانگ'}}]);
 expect(fetcher.mock.calls.some(([url,init])=>String(url).includes('/contacts/')&&['POST','PATCH','PUT'].includes(init?.method||''))).toBe(false);
});
it('shows signed party information without an edit form',async()=>{
 const initial=record();initial.parties![0].signature_status='SIGNED';setup(initial);
 await screen.findByRole('heading',{name:'نام مشترک'});switchTab('طرفین');
 expect(screen.queryByRole('button',{name:'ویرایش مشخصات'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'مشاهده مشخصات'}));
 expect(screen.getByRole('dialog')).toBeTruthy();
 expect(screen.queryByLabelText('نام شخص')).toBeNull();
 expect(screen.queryByRole('button',{name:'ذخیره مشخصات شخص'})).toBeNull();
});
it('saves formatted general terms while omitting removed specific and transaction documents',async()=>{
 const fetcher=setup();await screen.findByRole('heading',{name:'نام مشترک'});
 switchTab('بندهای عمومی');
 const editor=await screen.findByLabelText('متن بندهای عمومی قرارداد',undefined,{timeout:5000});
 await act(async()=>{(editor as any).editor.commands.setContent('<p><strong>بند عمومی قالب‌دار</strong></p>');});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره بندهای عمومی'}));
 await screen.findByText('اطلاعات و متن قرارداد ذخیره شد.');
 const call=fetcher.mock.calls.find(([url])=>String(url).endsWith('/save_content/'));
 const body=JSON.parse(String(call?.[1]?.body));
 expect(body.general_terms.body_document.content[0].content[0].marks[0].type).toBe('bold');
 expect(body.specific_terms).toBeUndefined();expect(body.content_documents).toBeUndefined();
 switchTab('بازبینی نهایی');
 expect(screen.getByText('بند عمومی قالب‌دار').tagName).toBe('STRONG');
});
it('hides plates for dastdarmi and omits them when saving',async()=>{
 const row=record();
 row.details_schema={...schema,sections:schema.sections.map(section=>section.key==='property'?{...section,fields:section.fields.map(field=>field.key==='title_type'?{...field,type:'select',options:{'عادی':'عادی','دستدارمی':'دستدارمی'}}:field)}:section)};
 row.registration_details={main_plate:'۱۲'};
 const fetcher=setup(row);await screen.findByRole('heading',{name:'نام مشترک'});switchTab('موضوع قرارداد');
 expect((screen.getByLabelText('پلاک ثبتی اصلی') as HTMLInputElement).value).toBe('۱۲');
 fireEvent.change(screen.getByLabelText('نوع سند',{selector:'select'}),{target:{value:'دستدارمی'}});
 expect(screen.queryByLabelText('پلاک ثبتی اصلی')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'ذخیره موضوع و مشخصات ثبتی'}));
 await screen.findByText('اطلاعات و متن قرارداد ذخیره شد.');
 const call=fetcher.mock.calls.find(([url])=>String(url).endsWith('/save_content/'));
 expect(JSON.parse(String(call?.[1]?.body)).registration_details).toEqual({});
});
it('uses only server role policy for adding a partnership party',async()=>{
 const row=record();
 row.details_schema={...schema,required_roles:['BUYER','SELLER','REPRESENTATIVE'],fixed_roles:['SELLER'],editable_roles:['BUYER','REPRESENTATIVE'],default_add_role:'BUYER',default_owner_role:'SELLER',party_roles:{BUYER:'سازنده',SELLER:'مالک',REPRESENTATIVE:'نماینده'}};
 
 setup(row);await screen.findByRole('heading',{name:'نام مشترک'});switchTab('طرفین');
 fireEvent.click(screen.getByRole('button',{name:'افزودن سازنده'}));
 const select=screen.getByLabelText('نقش در همین قرارداد',{selector:'select'});
 expect((select as HTMLSelectElement).value).toBe('BUYER');
 expect(within(select).getAllByRole('option',{hidden:true}).map(option=>option.textContent)).toEqual(['سازنده','نماینده']);
 expect(within(select).queryByRole('option',{name:'مالک',hidden:true})).toBeNull();
});
it('renders server family tabs and fills their preview without a generic dates tab',async()=>{
 const row=record();
 row.details_schema={...schema,layout:{financial_title:'شرایط مالی',sections:[{key:'delivery',title:'تحویل و تنظیم سند',fields:[{key:'notary_number',label:'شماره دفترخانه',type:'text'}],template:'دفترخانه {{notary_number}}'}]},sections:[...schema.sections,{key:'delivery',title:'تحویل و تنظیم سند',fields:[{key:'notary_number',label:'شماره دفترخانه',type:'text'}]}]};
 const fetcher=setup(row);await screen.findByRole('heading',{name:'نام مشترک'});
 expect(screen.queryByRole('tab',{name:'تاریخ‌ها و تعهدات'})).toBeNull();
 switchTab('تحویل و تنظیم سند');expect(screen.getByText('دفترخانه [شماره دفترخانه: ثبت نشده]')).toBeTruthy();
 fireEvent.change(screen.getByLabelText('شماره دفترخانه'),{target:{value:'۲۲'}});
 expect(screen.getByText('دفترخانه ۲۲')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'ذخیره تحویل و تنظیم سند'}));
 await screen.findByText('اطلاعات و متن قرارداد ذخیره شد.');
 const call=fetcher.mock.calls.find(([url])=>String(url).endsWith('/save_content/'));
 expect(JSON.parse(String(call?.[1]?.body)).contract_details.notary_number).toBe('۲۲');
 switchTab('بازبینی نهایی');expect(screen.getByText('دفترخانه ۲۲')).toBeTruthy();
});
it('edits a type-specific section template in manager settings',async()=>{
 let template={id:9,deal_type:1,deal_type_name:'فروش',title:'عمومی فروش',body:'متن عمومی',is_active:true,default_title:'عمومی فروش',default_body:'متن پایه',section_templates:{},layout:{financial_title:'شرایط مالی',sections:[{key:'delivery',title:'تحویل و تنظیم سند',fields:[{key:'handover_date',label:'تاریخ تحویل',type:'date'}],template:'تحویل {{handover_date}}'}]}};
 const fetcher=vi.fn(async(_url:RequestInfo|URL,init?:RequestInit)=>{if(init?.method==='PATCH'){template={...template,...JSON.parse(String(init.body))};return new Response(JSON.stringify(template));}return new Response(JSON.stringify([template]));});vi.stubGlobal('fetch',fetcher);
 render(<ContractTemplatesManager csrfToken="" onClose={vi.fn()} onSaved={vi.fn()}/>);
 const input=await screen.findByLabelText('متن آماده تحویل و تنظیم سند');
 fireEvent.change(input,{target:{value:'موعد تحویل {{handover_date}}'}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره الگوی عمومی'}));
 await screen.findByText('الگوی عمومی ذخیره شد؛ متن قراردادهای قبلی تغییر نکرد.');
 expect(JSON.parse(String(fetcher.mock.calls.find(([,init])=>init?.method==='PATCH')?.[1]?.body)).section_templates).toEqual({delivery:'موعد تحویل {{handover_date}}'});
});
it('does not collect or display an effective date in the contract information tab',async()=>{
 const row=record();row.effective_at='2026-11-01T12:00:00Z';row.contract_details={...row.contract_details,effective_date:'2026-11-01'};
 setup(row);await screen.findByRole('heading',{name:'نام مشترک'});
 expect(screen.queryByText('شروع اجرای قرارداد')).toBeNull();
 expect(screen.queryByText(/تاریخ اثر:/)).toBeNull();
 expect(screen.queryByRole('button',{name:'ذخیره تاریخ شروع اجرا'})).toBeNull();
 expect(screen.queryByRole('button',{name:'انتخاب تاریخ'})).toBeNull();
});

it('does not collect witness details in the parties form',async()=>{
 const row=record();
 row.details_schema={...schema,sections:[...schema.sections,{key:'witnesses',title:'مشخصات شهود',fields:[{key:'witness_1_name',label:'نام شاهد اول',type:'text'}]}]};
 setup(row);await screen.findByRole('heading',{name:'نام مشترک'});switchTab('طرفین');
 expect(screen.queryByLabelText('نام شاهد اول')).toBeNull();
 expect(screen.queryByRole('button',{name:'ذخیره مشخصات شهود'})).toBeNull();
});
it('treats sale effects as an ordinary dynamic tab without a special general tab',async()=>{
 const row=record();
 const layout={financial_title:'ماده ۳- ثمن معامله و پرداخت',document:{title:'مبایعه نامه',party_title:'ماده 1- طرفین قرارداد',witness_statement:'گواهی نمونه',source_sha256:'test'},sections:[
  {key:'sale_subject',title:'ماده 2- موضوع و مشخصات مورد معامله',placement:'subject' as const,fields:[],template:'موضوع نمونه'},
  {key:'sale_price',title:'ماده ۳- ثمن معامله و پرداخت',placement:'financial' as const,fields:[],template:'ثمن نمونه'},
  {key:'sale_effects',title:'ماده ۶- آثار قرارداد',fields:[{key:'seller_daily_penalty',label:'وجه التزام فروشنده',type:'text'}],template:'وجه التزام {{seller_daily_penalty}} تومان'},
 ]};
 row.details_schema={...schema,layout,sections:[...schema.sections,...layout.sections]};row.behavior={...emptyBehavior(),ownership:{...emptyBehavior().ownership,enabled:true}};
 const fetcher=setup(row);await screen.findByRole('heading',{name:'نام مشترک'});
 expect(screen.queryByRole('tab',{name:'بندهای عمومی'})).toBeNull();
 switchTab('آثار قرارداد');
 fireEvent.change(screen.getByLabelText('وجه التزام فروشنده'),{target:{value:'25000'}});
 expect(screen.getByText('وجه التزام 25000 تومان')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'ذخیره ماده ۶- آثار قرارداد'}));
 await screen.findByText('اطلاعات و متن قرارداد ذخیره شد.');
 const call=fetcher.mock.calls.find(([url])=>String(url).endsWith('/save_content/'));
 const body=JSON.parse(String(call?.[1]?.body));
 expect(body.contract_details.seller_daily_penalty).toBe('25000');
 expect(body.general_terms).toBeUndefined();
});

it('uses one canonical financial form and prints its payments once for shared articles',async()=>{
 const row=record();
 const layout={financial_title:'ماده ۳- ثمن معامله و پرداخت',document:{title:'فروش',party_title:'ماده ۱- طرفین',witness_statement:'',source_sha256:'test'},shared_articles:{parties:{title:'ماده ۱- طرفین',body:''},subject:{title:'موضوع',body:''},financial:{title:'ماده ۳- ثمن معامله و پرداخت',body:'تبصره اختصاصی فروش'}},sections:[{key:'sale_price',title:'ماده ۳- ثمن معامله و پرداخت',placement:'financial' as const,fields:[{key:'sale_unit_price_rial',label:'قیمت هر مترمربع (ریال)',type:'text'}],template:'ثمن از قرار هر مترمربع {{sale_unit_price_rial}} ریال تعیین گردید.'}]};
 row.behavior={...emptyBehavior(),ownership:{...emptyBehavior().ownership,enabled:true}};row.details_schema={...schema,layout};
 row.payment_schedule=[{title:'پرداخت منحصربه‌فرد',amount:'1000',method:'TRANSFER',due_date:'2026-12-01'}];
 const fetcher=setup(row);await screen.findByRole('heading',{name:'نام مشترک'});
 switchTab('ثمن معامله و پرداخت');
 expect(screen.getByLabelText('ودیعه')).toBeTruthy();
 expect(screen.getByRole('button',{name:'افزودن پرداخت'})).toBeTruthy();
 expect(await screen.findByLabelText('متن ماده ثمن معامله و پرداخت')).toBeTruthy();
 expect(screen.getByLabelText('متن ماده ثمن معامله و پرداخت').textContent).toContain('تبصره اختصاصی فروش');
 expect(screen.getByLabelText('قیمت هر مترمربع (ریال)')).toBeTruthy();
 expect(screen.queryByRole('button',{name:'ذخیره قیمت متری'})).toBeNull();
 expect(screen.queryByRole('button',{name:'ذخیرهٔ شرایط مالی'})).toBeNull();
 expect(screen.queryByRole('button',{name:'ذخیره برنامه پرداخت‌ها'})).toBeNull();
 expect(screen.queryByRole('button',{name:'ذخیره نحوه پرداخت'})).toBeNull();
 expect(screen.queryByLabelText('نحوه و شرایط پرداخت')).toBeNull();
 const amounts=screen.getByRole('region',{name:'مبلغ معامله و قیمت متری'});
 expect(within(amounts).getByLabelText('ودیعه')).toBeTruthy();
 expect(within(amounts).getByLabelText('قیمت هر مترمربع (ریال)')).toBeTruthy();
 fireEvent.change(screen.getByLabelText('ودیعه'),{target:{value:'9000'}});
 fireEvent.change(screen.getByLabelText('مبلغ (تومان) 1'),{target:{value:'1234'}});
 fireEvent.change(screen.getByLabelText('قیمت هر مترمربع (ریال)'),{target:{value:'250000000'}});
 expect(fetcher.mock.calls.some(([,init])=>init?.method==='POST')).toBe(false);
 fireEvent.click(screen.getByRole('button',{name:'ذخیره متن ماده ثمن'}));
 await screen.findByText('اطلاعات و متن قرارداد ذخیره شد.');
 expect(screen.queryByText(/کادر تکراری قدیمی/)).toBeNull();
 const saved=JSON.parse(String(fetcher.mock.calls.find(([url])=>String(url).endsWith('/save_content/'))?.[1]?.body));
 expect(saved.contract_details.sale_unit_price_rial).toBe('250000000');
 expect(saved.version).toBe(2);expect(saved.payment_schedule[0].amount).toBe('1234');
 const money=JSON.parse(String(fetcher.mock.calls.find(([url])=>String(url).endsWith('/save_terms/'))?.[1]?.body));
 expect(money.terms.deposit).toBe('9000');
 const editor=screen.getByLabelText('متن ماده ثمن معامله و پرداخت');
 await act(async()=>{(editor as any).editor.commands.setContent('<p><strong>متن ثمن ویرایش دستی</strong></p>');});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره متن ماده ثمن'}));
 await waitFor(()=>expect(fetcher.mock.calls.filter(([url])=>String(url).endsWith('/save_content/'))).toHaveLength(2));
 const articleSave=JSON.parse(String(fetcher.mock.calls.filter(([url])=>String(url).endsWith('/save_content/')).at(-1)?.[1]?.body));
 expect(articleSave.content_documents.financial_article.content[0].content[0].marks[0].type).toBe('bold');
 fireEvent.click(screen.getByRole('button',{name:'بازسازی متن ثمن از مبالغ و پرداخت‌ها'}));
 expect(screen.getByRole('dialog',{name:'بازسازی متن ثمن؟'})).toBeTruthy();
 fireEvent.click(within(screen.getByRole('dialog',{name:'بازسازی متن ثمن؟'})).getByRole('button',{name:'انصراف'}));
 expect(screen.getByLabelText('متن ماده ثمن معامله و پرداخت').textContent).toContain('متن ثمن ویرایش دستی');
 row.contract_details={...row.contract_details,sale_unit_price_rial:'250000000'};
 cleanup();
 render(<ContractReview contract={row}/>);
 expect(screen.queryByText(/کادر تکراری قدیمی/)).toBeNull();
 expect(screen.getAllByText(/جزئیات پرداخت.*پرداخت منحصربه‌فرد/)).toHaveLength(1);
 expect(screen.getAllByText('تبصره اختصاصی فروش')).toHaveLength(1);
 expect(screen.getByText(/ثمن از قرار هر مترمربع/).textContent).toContain('250000000');
 cleanup();render(<ContractReview contract={{...row,content_documents:articleSave.content_documents}}/>);
 expect(screen.getByText('متن ثمن ویرایش دستی').tagName).toBe('STRONG');
 expect(screen.queryByText('تبصره اختصاصی فروش')).toBeNull();
});

it('keeps source tabs free of legacy general forms and duplicate subject fields',async()=>{
 const row=record();
 const sections=[{key:'sale_subject',title:'ماده ۲- موضوع',placement:'subject' as const,fields:[{key:'title_number',label:'شماره / شناسه سند',type:'text'},{key:'sale_main_plate',label:'پلاک اصلی تکراری',type:'text',value_source:'registry_main_plate'},{key:'area',label:'مساحت اختصاصی',type:'text'}],template:'موضوع {{title_number}} {{sale_main_plate}} {{area}}'}, {key:'sale_price',title:'ماده ۳- ثمن',placement:'financial' as const,fields:[],template:'مالی قدیمی'},...['تنظیم سند','تسلیم','آثار','حق الزحمه','نسخ'].map((title,index)=>({key:`article_${index+4}`,title:`ماده ${index+4}- ${title}`,fields:[],template:`متن جاری ${title}`}))];
 row.details_schema={...schema,layout:{document:{title:'فروش',party_title:'ماده ۱- طرفین',witness_statement:'',source_sha256:'test'},financial_title:'ماده ۳- ثمن',shared_articles:{parties:{title:'طرفین',body:'توضیح جاری طرفین'},subject:{title:'موضوع',body:'توضیح جاری موضوع'},financial:{title:'ثمن',body:'تبصره جاری ثمن'}},sections}};
 row.behavior={...emptyBehavior(),ownership:{...emptyBehavior().ownership,enabled:true}};
 const fetcher=setup(row);await screen.findByRole('heading',{name:'نام مشترک'});
 expect(screen.getAllByRole('tab').map(node=>node.textContent)).toEqual(['اطلاعات قرارداد','طرفین','مالکیت‌ها','موضوع','ثمن','تنظیم سند','تسلیم','آثار','حق الزحمه','نسخ','اسناد و پیوست‌ها','بازبینی نهایی']);
 switchTab('طرفین');expect(screen.getByText('توضیح جاری طرفین')).toBeTruthy();
 expect(screen.queryByLabelText(/تاریخ تولد/)).toBeNull();
 switchTab('موضوع');expect(screen.getByText('توضیح جاری موضوع')).toBeTruthy();
 expect(screen.getAllByLabelText('شماره / شناسه سند')).toHaveLength(1);
 expect(screen.queryByLabelText('پلاک اصلی تکراری')).toBeNull();
 expect(screen.queryByLabelText('مساحت اختصاصی')).toBeNull();
 expect(screen.getByLabelText('متن موضوع قرارداد')).toBeTruthy();
 expect(screen.getByRole('button',{name:'بازسازی متن موضوع قرارداد'})).toBeTruthy();
 expect(screen.getByRole('button',{name:'ذخیره متن موضوع قرارداد'})).toBeTruthy();
 const overrides:Record<string,any>={};
 for(const [index,title] of ['تنظیم سند','تسلیم','آثار','حق الزحمه','نسخ'].entries()){
  switchTab(title);expect(await screen.findByText(`متن جاری ${title}`)).toBeTruthy();
  const editor=await screen.findByRole('textbox',{name:`متن ماده ${index+4}- ${title}`});
  await act(async()=>{(editor as any).editor.commands.setContent(`<p><strong>اختصاصی ${title}</strong></p>`);});
  fireEvent.click(screen.getByRole('button',{name:`ذخیره متن ماده ${index+4}- ${title}`}));
  await waitFor(()=>expect(fetcher.mock.calls.filter(([url])=>String(url).endsWith('/save_content/'))).toHaveLength(index+1));
  await screen.findByText('اطلاعات و متن قرارداد ذخیره شد.');
  const body=JSON.parse(String(fetcher.mock.calls.filter(([url])=>String(url).endsWith('/save_content/')).at(-1)?.[1]?.body));
  expect(body.content_documents[`article_article_${index+4}`].content[0].content[0].text).toBe(`اختصاصی ${title}`);
  Object.assign(overrides,body.content_documents);
  expect(screen.queryByLabelText('متن بندهای عمومی قرارداد')).toBeNull();
 }
 switchTab('اسناد و پیوست‌ها');expect(screen.getByRole('button',{name:'بارگذاری پیوست‌ها'})).toBeTruthy();
 switchTab('بازبینی نهایی');expect(screen.getByRole('button',{name:'چاپ قرارداد با سربرگ'})).toBeTruthy();
 expect(screen.queryByText('بندهای عمومی قرارداد ذخیره نشده‌اند.')).toBeNull();
 cleanup();render(<ContractReview contract={{...row,content_documents:overrides}}/>);
 for(const title of ['تنظیم سند','تسلیم','آثار','حق الزحمه','نسخ'])expect(screen.getByText(`اختصاصی ${title}`).tagName).toBe('STRONG');
});

it('saves the article eight drafting date independently of the effective date',async()=>{
 const row=record();
 const section={key:'sale_article_8',title:'ماده 8- نسخ قرارداد',fields:[{key:'sale_effective_date',label:'تاریخ تنظیم قرارداد',type:'date'}],template:'تاریخ تنظیم {{sale_effective_date}}'};
 row.details_schema={...schema,sections:[...schema.sections,{key:'dates',title:'تاریخ‌ها',fields:[{key:'effective_date',label:'تاریخ اثر',type:'date'}]}],layout:{document:{title:'فروش',party_title:'ماده ۱- طرفین',source_sha256:'test',witness_statement:''},financial_title:'ثمن',shared_articles:{parties:{title:'طرفین',body:''},subject:{title:'موضوع',body:''},financial:{title:'ثمن',body:''}},sections:[section]}};
 row.contract_details={...row.contract_details,effective_date:'2026-11-01'};row.effective_at='2026-11-01T12:00:00Z';
 const fetcher=setup(row);await screen.findByRole('heading',{name:'نام مشترک'});
 switchTab('نسخ قرارداد');
 fireEvent.click(screen.getByRole('button',{name:'انتخاب تاریخ'}));
 fireEvent.click(screen.getByRole('button',{name:'امروز'}));
 const editor=await screen.findByRole('textbox',{name:'متن ماده 8- نسخ قرارداد'});
 await waitFor(()=>expect(editor.textContent).not.toContain('ثبت نشده'));
 fireEvent.click(screen.getByRole('button',{name:'ذخیره متن ماده 8- نسخ قرارداد'}));
 await screen.findByText('اطلاعات و متن قرارداد ذخیره شد.');
 const body=JSON.parse(String(fetcher.mock.calls.find(([url])=>String(url).endsWith('/save_content/'))?.[1]?.body));
 expect(body.contract_details.sale_effective_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
 expect(body.contract_details.effective_date).toBe('2026-11-01');
 expect(body.content_documents.article_sale_article_8).toBeTruthy();
});

it('uploads separate attachment rows with individual descriptions and retries only remaining rows',async()=>{
 const row=record();setup(row);await screen.findByRole('heading',{name:'نام مشترک'});
 let failSecond=true;
 const uploaded:string[]=[];
 const fetcher=vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{
  const url=String(input).split('?')[0];
  if(url.endsWith('/add_attachment/')){
   const form=init!.body as FormData;const file=form.get('file') as File;
   if(file.name==='second.pdf'&&failSecond)return new Response(JSON.stringify({detail:'خطای آزمایشی بارگذاری'}),{status:500});
   uploaded.push(file.name);const attachment={id:uploaded.length,filename:file.name,file:'/media/'+file.name,document_type:form.get('document_type')};
   row.attachments=[...(row.attachments||[]),attachment];return new Response(JSON.stringify(attachment),{status:201});
  }
  return new Response(JSON.stringify(url==='/crm/api/contracts/'?{results:[row],next:null}:url==='/crm/api/contracts/1/'?row:{results:[],next:null}));
 });vi.stubGlobal('fetch',fetcher);
 switchTab('اسناد و پیوست‌ها');
 fireEvent.click(screen.getByRole('button',{name:'افزودن پیوست'}));
 fireEvent.click(screen.getByRole('button',{name:'افزودن پیوست'}));
 const files=[new File(['one'],'first.pdf',{type:'application/pdf'}),new File(['two'],'second.pdf',{type:'application/pdf'}),new File(['three'],'third.pdf',{type:'application/pdf'})];
 files.forEach((file,index)=>{
  Object.defineProperty(file,'arrayBuffer',{value:async()=>new TextEncoder().encode(file.name).buffer});
  const input=screen.getByLabelText(`فایل پیوست ${index+1}`) as HTMLInputElement;
  expect(input.multiple).toBe(false);
  fireEvent.change(input,{target:{files:[file]}});
  fireEvent.change(screen.getByLabelText(`توضیح پیوست ${index+1}`),{target:{value:`توضیح مستقل ${index+1}`}});
 });
 expect(screen.queryByLabelText('انتخاب فایل‌های پیوست')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'بارگذاری پیوست‌ها'}));
 await screen.findByText(/خطای آزمایشی بارگذاری/);
 expect(uploaded).toEqual(['first.pdf']);
 expect(screen.getAllByRole('group',{name:/^پیوست/})).toHaveLength(2);
 expect((screen.getByLabelText('توضیح پیوست 1') as HTMLInputElement).value).toBe('توضیح مستقل 2');
 expect(screen.getByRole('link',{name:'first.pdf'})).toBeTruthy();
 failSecond=false;
 fireEvent.click(screen.getByRole('button',{name:'بارگذاری پیوست‌ها'}));
 await screen.findByText('۲ پیوست قرارداد بارگذاری شد.');
 expect(uploaded).toEqual(['first.pdf','second.pdf','third.pdf']);
 expect(screen.queryByRole('group',{name:/^پیوست/})).toBeNull();
 expect(row.attachments?.map(item=>item.document_type)).toEqual(['توضیح مستقل 1','توضیح مستقل 2','توضیح مستقل 3']);
 expect(screen.getByRole('link',{name:'second.pdf'})).toBeTruthy();
 expect(fetcher.mock.calls.filter(([url])=>String(url).endsWith('/add_attachment/'))).toHaveLength(4);
});

it('saves the source rental article together with canonical money and its extra bank fields',async()=>{
 const row=record();
 row.details_schema={...schema,layout:{document:{title:'اجاره‌نامه',party_title:'ماده ۱ ـ طرفین',witness_statement:'',source_sha256:'test'},financial_title:'ماده ۴ ـ اجاره بها و نحوه پرداخت',shared_articles:{parties:{title:'طرفین',body:''},subject:{title:'موضوع',body:''},financial:{title:'مالی',body:''}},sections:[{key:'subject',placement:'subject',title:'ماده ۲ ـ موضوع',fields:[],template:'موضوع ملک'},{key:'duration',title:'ماده ۳ ـ مدت اجاره',fields:[{key:'rent_months',label:'مدت اجاره',type:'integer'}],template:'مدت {{rent_months}} ماه'},{key:'price',placement:'financial',title:'ماده ۴ ـ اجاره بها و نحوه پرداخت',fields:[{key:'deposit_amount',label:'ودیعه',type:'text',value_source:'rent_deposit_rial'},{key:'bank',label:'بانک ودیعه',type:'text'}],template:'ودیعه {{deposit_amount}} ریال، بانک {{bank}}'}]}};
 const fetcher=setup(row);await screen.findByRole('heading',{name:'نام مشترک'});
 switchTab('اجاره بها و نحوه پرداخت');
 fireEvent.change(screen.getByRole('textbox',{name:'ودیعه'}),{target:{value:'2000'}});
 fireEvent.change(screen.getByRole('textbox',{name:'بانک ودیعه'}),{target:{value:'بانک آزمایشی'}});
 expect(screen.queryByRole('button',{name:'ذخیرهٔ شرایط مالی'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'ذخیره متن اجاره بها و نحوه پرداخت'}));
 await screen.findByText('اطلاعات و متن قرارداد ذخیره شد.');
 const terms=JSON.parse(String(fetcher.mock.calls.find(([url])=>String(url).endsWith('/save_terms/'))?.[1]?.body));
 const content=JSON.parse(String(fetcher.mock.calls.find(([url])=>String(url).endsWith('/save_content/'))?.[1]?.body));
 expect(terms.terms.deposit).toBe('2000');expect(content.version).toBe(2);
 expect(content.contract_details.bank).toBe('بانک آزمایشی');
 expect(JSON.stringify(content.content_documents.financial_article)).toContain('۲۰٬۰۰۰');
 expect(JSON.stringify(content.content_documents.financial_article)).toContain('بانک آزمایشی');
});

it.each(['SALE','RENT','PRE_SALE','PARTNERSHIP'])('places and saves the common postal code in document details for %s',async family=>{
 const row=record();row.deal_type_name=family;
 row.details_schema={...schema,layout:{document:{title:'قرارداد',party_title:'ماده ۱ ـ طرفین',witness_statement:'',source_sha256:'test'},financial_title:'شرایط مالی',shared_articles:{parties:{title:'طرفین',body:''},subject:{title:'موضوع',body:''},financial:{title:'مالی',body:''}},sections:[{key:'subject',title:'ماده ۲ ـ موضوع قرارداد',placement:'subject',template:'موضوع {{extra}}',fields:[{key:'extra',label:'اطلاعات اختصاصی',type:'text'}]},{key:'finance',title:'ماده ۳ ـ مالی',placement:'financial',template:'مالی',fields:[]}]}};
 const fetcher=setup(row);await screen.findByRole('heading',{name:'نام مشترک'});switchTab('موضوع قرارداد');
 const card=screen.getByRole('heading',{name:'مشخصات سند در این قرارداد'}).closest('section')!;
 fireEvent.change(within(card).getByRole('textbox',{name:'کدپستی'}),{target:{value:'0123456789'}});
 expect(screen.getByRole('heading',{name:'اطلاعات تکمیلی موضوع قرارداد'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'ذخیره متن موضوع قرارداد'}));
 await screen.findByText('اطلاعات و متن قرارداد ذخیره شد.');
 const body=JSON.parse(String(fetcher.mock.calls.find(([url])=>String(url).endsWith('/save_content/'))?.[1]?.body));
 expect(body.contract_details.postal_code).toBe('0123456789');
 expect(body.subject_text).toContain('۰۱۲۳۴۵۶۷۸۹');
 expect(JSON.stringify(body.content_documents.subject_article)).toContain('۰۱۲۳۴۵۶۷۸۹');
});

it('shows no-signature roles without a pending signature action and confirms keep supply accurately',async()=>{
 const row=record();
 row.behavior={...emptyBehavior(),roles:[{code:'LANDLORD',label:'آزمایشی ناظر',group:'independent',source:'manual',minimum:0,maximum:null,required_at:'signature',signature:false,locked:false,allow_multiple_groups:false,required_fields:[]}]};
 row.signatures_complete=true;
 setup(row);await screen.findByRole('heading',{name:'نام مشترک'});switchTab('بازبینی نهایی');
 expect(screen.queryByRole('button',{name:'ثبت امضای دستی'})).toBeNull();
 expect(screen.getByText('نیاز به امضا ندارد')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'قطعی‌سازی قرارداد'}));
 expect(screen.getByRole('dialog').textContent).toContain('عرضه حفظ می‌شود');
 expect(screen.getByRole('dialog').textContent).not.toContain('عرضه‌های ملک طبق چرخه قرارداد متوقف');
});
it('shows representative substitution separately from a missing principal signature',async()=>{
 const row=record();
 row.behavior={...emptyBehavior(),roles:[{code:'LANDLORD',label:'آزمایشی اصیل',group:'supplier',source:'manual',minimum:1,maximum:null,required_at:'signature',signature:true,locked:false,allow_multiple_groups:false,required_fields:[]},{code:'observer',label:'آزمایشی نماینده',group:'independent',source:'manual',minimum:0,maximum:null,required_at:'signature',signature:false,locked:false,allow_multiple_groups:false,required_fields:[]}]};
 row.parties!.push({id:5,contact:6,contact_name:'نماینده آزمایشی',party_role:'observer',signature_status:'PENDING'});
 row.representations=[{id:1,principal_id:3,representative_id:5,authority:'آزمایشی اختیار',signature_policy:'representative'}];
 setup(row);await screen.findByRole('heading',{name:'نام مشترک'});switchTab('بازبینی نهایی');
 expect(screen.getAllByRole('button',{name:'ثبت امضای دستی'})).toHaveLength(1);
 expect(screen.getByText('امضا با نماینده ثبت می‌شود')).toBeTruthy();
});
it('previews the commission decision frozen at signing instead of the stale behavior snapshot', async () => {
 const row=record();
 row.signatures_complete=true;
 row.content_history=[{action:'frozen_finance',enabled:true,amount:'36000000'}];
 setup(row);
 await screen.findByRole('heading',{name:'نام مشترک'});
 switchTab('بازبینی نهایی');
 fireEvent.click(screen.getByRole('button',{name:'قطعی‌سازی قرارداد'}));
 const preview=screen.getByRole('dialog',{name:'تأیید قطعی‌سازی قرارداد'});
 expect(preview.textContent).toContain('بدهی کمیسیون طبق تقسیم انتخابی ایجاد می‌شود.');
 expect(preview.textContent).not.toContain('کمیسیون خودکار ایجاد نمی‌شود.');
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
