// @vitest-environment jsdom
import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {render, cleanup,fireEvent,screen,waitFor,within} from '@testing-library/react';
vi.mock('../../shared/components/ui/JalaliDateTimeInput',()=>({JalaliDateTimeInput:({label,value,onChange}:any)=><label>{label}<input value={value} onChange={event=>onChange(event.target.value)}/></label>}));
vi.mock('../../shared/components/ui/ConsultantCombobox',()=>({ConsultantCombobox:({label,value,onChange,consultants}:any)=><label>{label}<select value={value} onChange={event=>onChange(event.target.value)}><option value="">انتخاب کارشناس</option>{consultants.map((p:any)=><option key={p.id} value={p.id}>{p.full_name}</option>)}</select></label>}));
import {setRequestAccess} from '../../shared/lib/requestPermissions';
import {PropertyCasesPage} from './pages/PropertyCasesPage';
const record={id:101,code:'PC-101',contact:1,contact_name:'مالک آزمایشی',sales_range:1,sales_range_name:'رنج اول',lead_status:'ACCEPTED',acceptance_status:'ACCEPTED',status:'ACTIVE',stage:'appraisal',assigned_to:4,assigned_to_name:'کارشناس اول',case_owner:4,version:6,due_at:'2030-12-01T12:00:00Z',can_change_owner:true};
const ranges=[{id:1,name:'رنج اول',staff:[{id:4,full_name:'کارشناس اول',role:'AGENT'}]},{id:2,name:'رنج دوم',staff:[{id:5,full_name:'کارشناس دوم',role:'AGENT'}]}];
function response(value:unknown,status=200){return new Response(JSON.stringify(value),{status});}
function api({allowed=true,options=ranges,failed=false,optionsFailed=false}={}){return vi.fn(async(input,init)=>{
 const url=String(input);
 if(init?.method==='POST')return response(failed?{detail:'انتقال انجام نشد'}:{...record,sales_range:2,assigned_to:5,case_owner:5},failed?400:200);
 if(url.includes('owner-options'))return response(optionsFailed?{detail:'گزینه‌ها دریافت نشد'}:options,optionsFailed?500:200);
 if(/\/property-cases\/101\//.test(url))return response({...record,can_change_owner:allowed});
 return response([]);
});}
beforeEach(()=>{window.history.replaceState({},'', '/app/property-cases/101/');Element.prototype.scrollIntoView=vi.fn();});
afterEach(()=>{cleanup();setRequestAccess(null);vi.unstubAllGlobals();});
for(const role of ['internal_manager','range_manager'])it(`selects destination before its expert for ${role}`,async()=>{
 const fetcher=api();vi.stubGlobal('fetch',fetcher);render(<PropertyCasesPage csrfToken="" role={role} currentUserId="2" recordId="101" navigate={vi.fn()}/>);
 const button=(await screen.findAllByRole('button',{name:'ارجاع به مسئول دیگر',exact:true}))[1];
 expect(within(button.parentElement!.parentElement!).getByText('رنج')).toBeTruthy();
 expect(fetcher.mock.calls.some(([url])=>String(url).includes('owner-options'))).toBe(false);
 fireEvent.click(button);
 const range=await screen.findByRole('combobox',{name:'رنج مقصد'});
 const expert=screen.getByLabelText('مشاور مسئول پرونده') as HTMLSelectElement;
 expect(expert.value).toBe('4');
 fireEvent.keyDown(range,{key:'Enter'});
 const option=await screen.findByRole('option',{name:'رنج دوم'});fireEvent.pointerUp(option,{pointerType:'touch'});fireEvent.click(option);
 expect(expert.value).toBe('');expect(within(expert).queryByText('کارشناس اول')).toBeNull();
 expect(screen.getByRole('button',{name:'ثبت ارجاع'}).hasAttribute('disabled')).toBe(true);
 fireEvent.change(expert,{target:{value:'5'}});
 fireEvent.change(screen.getByLabelText('دلیل تغییر مسئولیت'),{target:{value:'انتقال آزمایشی'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت ارجاع'}));
 await waitFor(()=>expect(fetcher.mock.calls.some(([,init])=>init?.method==='POST')).toBe(true));
 const call=fetcher.mock.calls.find(([,init])=>init?.method==='POST')!;
 expect(JSON.parse(String(call[1]?.body))).toMatchObject({sales_range:2,assigned_to:5,case_owner:5,version:6});
 await waitFor(()=>expect(screen.queryByRole('dialog',{name:'ارجاع به مسئول دیگر'})).toBeNull());
});
it('retains the selected range and expert on failure',async()=>{
 vi.stubGlobal('fetch',api({failed:true}));render(<PropertyCasesPage csrfToken="" role="internal_manager" recordId="101" navigate={vi.fn()}/>);
 fireEvent.click((await screen.findAllByRole('button',{name:'ارجاع به مسئول دیگر',exact:true}))[0]);
 fireEvent.keyDown(await screen.findByRole('combobox',{name:'رنج مقصد'}),{key:'Enter'});
 const option=await screen.findByRole('option',{name:'رنج دوم'});fireEvent.pointerUp(option,{pointerType:'touch'});fireEvent.click(option);
 fireEvent.change(screen.getByLabelText('مشاور مسئول پرونده'),{target:{value:'5'}});
 fireEvent.change(screen.getByLabelText('دلیل تغییر مسئولیت'),{target:{value:'انتقال آزمایشی'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت ارجاع'}));
 await screen.findAllByText('انتقال انجام نشد');
 expect((document.querySelector('select[name=owner_sales_range]') as HTMLSelectElement).value).toBe('2');
 expect((screen.getByLabelText('مشاور مسئول پرونده') as HTMLSelectElement).value).toBe('5');
});
it('does not request candidates or show actions without the server capability',async()=>{
 const fetcher=api({allowed:false});vi.stubGlobal('fetch',fetcher);render(<PropertyCasesPage csrfToken="" role="internal_manager" recordId="101" navigate={vi.fn()}/>);
 await screen.findByRole('heading',{name:'پرونده PC-101'});
 expect(screen.queryAllByRole('button',{name:'ارجاع به مسئول دیگر',exact:true})).toHaveLength(0);
 expect(fetcher.mock.calls.some(([url])=>String(url).includes('owner-options'))).toBe(false);
});
it('shows a single range as text and blocks an empty staff list',async()=>{
 vi.stubGlobal('fetch',api({options:[{id:1,name:'رنج اول',staff:[]}]}));render(<PropertyCasesPage csrfToken="" role="range_manager" recordId="101" navigate={vi.fn()}/>);
 fireEvent.click((await screen.findAllByRole('button',{name:'ارجاع به مسئول دیگر',exact:true}))[0]);
 await screen.findByText('رنج: رنج اول');
 expect(screen.queryByLabelText('رنج مقصد')).toBeNull();
 expect(screen.getByRole('button',{name:'ثبت ارجاع'}).hasAttribute('disabled')).toBe(true);
});
it('blocks submission when candidate loading fails and allows retry',async()=>{
 vi.stubGlobal('fetch',api({optionsFailed:true}));render(<PropertyCasesPage csrfToken="" role="range_manager" recordId="101" navigate={vi.fn()}/>);
 fireEvent.click((await screen.findAllByRole('button',{name:'ارجاع به مسئول دیگر',exact:true}))[0]);
 await screen.findByText('گزینه‌ها دریافت نشد');expect(screen.getByRole('button',{name:'تلاش دوباره'})).toBeTruthy();
 expect(screen.getByRole('button',{name:'ثبت ارجاع'}).hasAttribute('disabled')).toBe(true);
});

it('sends null when a company manager selects appraisal-only responsibility',async()=>{
 const fetcher=api({options:[{id:null,name:'بدون رنج — فقط کارشناسی',staff:[{id:5,full_name:'کارشناس دوم',role:'AGENT'}]},...ranges] as any});
 vi.stubGlobal('fetch',fetcher);
 render(<PropertyCasesPage csrfToken="" role="internal_manager" recordId="101" navigate={vi.fn()}/>);
 fireEvent.click((await screen.findAllByRole('button',{name:'ارجاع به مسئول دیگر',exact:true}))[0]);
 const select=await screen.findByRole('combobox',{name:'رنج مقصد'});
 fireEvent.keyDown(select,{key:'Enter'});
 fireEvent.click(await screen.findByRole('option',{name:'بدون رنج — فقط کارشناسی'}));
 fireEvent.change(screen.getByLabelText('مشاور مسئول پرونده'),{target:{value:'5'}});
 fireEvent.change(screen.getByLabelText('دلیل تغییر مسئولیت'),{target:{value:'آزمایشی کارشناسی مستقل'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت ارجاع'}));
 await waitFor(()=>expect(fetcher.mock.calls.some(([,init])=>init?.method==='POST')).toBe(true));
 const [,init]=fetcher.mock.calls.find(([,init])=>init?.method==='POST')!;
 expect(JSON.parse(String(init?.body)).sales_range).toBeNull();
});


it('assigns appraisal without any commercial ranges',async()=>{
 const fetcher=api({options:[{id:null,name:'بدون رنج — فقط کارشناسی',staff:[{id:5,full_name:'کارشناس دوم',role:'AGENT'}]}] as any});
 vi.stubGlobal('fetch',fetcher);
 render(<PropertyCasesPage csrfToken="" role="internal_manager" recordId="101" navigate={vi.fn()}/>);
 fireEvent.click((await screen.findAllByRole('button',{name:'ارجاع به مسئول دیگر',exact:true}))[0]);
 await screen.findByText('رنج: بدون رنج — فقط کارشناسی');
 await waitFor(()=>expect(within(screen.getByLabelText('مشاور مسئول پرونده')).getByText('کارشناس دوم')).toBeTruthy());
 fireEvent.change(screen.getByLabelText('مشاور مسئول پرونده'),{target:{value:'5'}});
 fireEvent.change(screen.getByLabelText('دلیل تغییر مسئولیت'),{target:{value:'آزمایشی بدون رنج تجاری'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت ارجاع'}));
 await waitFor(()=>expect(fetcher.mock.calls.some(([,init])=>init?.method==='POST')).toBe(true));
 const [,init]=fetcher.mock.calls.find(([,init])=>init?.method==='POST')!;
 expect(JSON.parse(String(init?.body))).toMatchObject({sales_range:null,case_owner:5,assigned_to:5});
});

it('does not describe an empty options response as absence of range staff',async()=>{
 vi.stubGlobal('fetch',api({options:[]}));
 render(<PropertyCasesPage csrfToken="" role="internal_manager" recordId="101" navigate={vi.fn()}/>);
 fireEvent.click((await screen.findAllByRole('button',{name:'ارجاع به مسئول دیگر',exact:true}))[0]);
 await screen.findByRole('button',{name:'دریافت دوباره کارشناسان'});
 expect(screen.queryByText('کارشناس فعالی برای این رنج موجود نیست.')).toBeNull();
 expect(screen.getByRole('button',{name:'ثبت ارجاع'}).hasAttribute('disabled')).toBe(true);
});

it('shows a permission error when candidate requests are blocked',async()=>{
 setRequestAccess({authenticated:true,role:'internal_manager',permissions:['case.view']});
 const fetcher=api();vi.stubGlobal('fetch',fetcher);
 render(<PropertyCasesPage csrfToken="" role="internal_manager" recordId="101" navigate={vi.fn()}/>);
 fireEvent.click((await screen.findAllByRole('button',{name:'ارجاع به مسئول دیگر',exact:true}))[0]);
 await screen.findByText('اجازه دریافت فهرست کارشناسان را ندارید؛ مجوزهای حساب را تازه‌سازی کنید.');
 expect(fetcher.mock.calls.some(([url])=>String(url).includes('owner-options'))).toBe(false);
 expect(screen.queryByText('کارشناس فعالی برای این رنج موجود نیست.')).toBeNull();
});
