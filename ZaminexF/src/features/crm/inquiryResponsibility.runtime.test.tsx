import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {useSavedNeedsRouting} from './components/useSavedNeedsRouting';
import {RangeRoutesButton} from './components/RangeRoutesPanel';
import type {InquiryRecord} from './lib/commercialDomain';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const people=[{id:7,name:'کارشناس'},{id:8,name:'کارشناس'}];
function Harness(){return useSavedNeedsRouting('',{id:1,version:4,status:'ACTIVE',needs_confirmed_at:'now',has_range_routes:true,routing_ready:false} as InquiryRecord,true,new Map([[1,'خرید']]),new Map(),()=>undefined);}
function setup(routes:unknown[]){const posts:Record<string,unknown>[]=[];vi.stubGlobal('fetch',vi.fn(async(_input,init)=>{const body=JSON.parse(init?.body||'{}');posts.push(body);return new Response(JSON.stringify(body.route_choices?{}:{routes,inquiry:{version:4}}));}));render(<Harness/>);return posts;}
const route=(district:number,preference=31,range=20)=>({preference,deal_type:1,district,ranges:[{id:range,name:`رنج ${range}`,mode:'manager',agents:people}]});
it('renders one selector for a hundred districts and posts one grouped decision',async()=>{
 const posts=setup(Array.from({length:100},(_,i)=>route(i+1)));
 await screen.findByRole('dialog');
 await waitFor(()=>expect(document.querySelectorAll('select')).toHaveLength(1));
 expect(document.querySelectorAll('option[value="7"]')[0].textContent).toContain('شناسه 7');
 fireEvent.change(document.querySelector('select')!,{target:{value:'7'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت ارجاع‌ها'}));
 await waitFor(()=>expect(posts).toHaveLength(2));
 expect(posts[1]).toEqual({version:4,route_choices:[{preference:31,sales_range:20,districts:Array.from({length:100},(_,i)=>i+1),assigned_to:7}]});
});
it('keeps same-type persisted needs and selected ranges separate',async()=>{
 setup([route(1),route(2,32),route(3,31,21)]);
 await waitFor(()=>expect(document.querySelectorAll('select')).toHaveLength(3));
});
it('allows leaving waiting routing without posting a decision',async()=>{
 const posts=setup([{...route(1),ranges:[{id:20,name:'منتظر',mode:'waiting',agents:[]}]}]);
 await screen.findByText('در انتظار تعیین کارشناس توسط مدیر دارای اختیار این رنج.');
 fireEvent.click(screen.getByRole('button',{name:'ادامه در زمانی دیگر'}));
 expect(screen.queryByRole('dialog')).toBeNull();expect(posts).toHaveLength(1);
});
it('deduplicates projection cards and sends responsibility version with one edit',async()=>{
 const posts:unknown[]=[];
 vi.stubGlobal('fetch',vi.fn(async(_input,init)=>{if(init?.method==='POST')posts.push(JSON.parse(init.body));return new Response(JSON.stringify({routes:[1,2].map(district=>({route_id:1,group:55,version:4,responsibility_version:9,preference:31,deal_type:1,district,deal_type_name:'خرید',district_name:district===1?'محله اول':'محله دوم',selected_range:20,ranges:[{id:20,name:'رنج',mode:'manager',agents:people}]}))}));}));render(<RangeRoutesButton csrfToken="" inquiryId={1}/>);
 fireEvent.click(screen.getByRole('button',{name:'مدیریت ارجاع‌ها'}));
 await screen.findByText('محله اول');
 expect(document.querySelectorAll('select')).toHaveLength(1);
 fireEvent.change(document.querySelector('select')!,{target:{value:'7'}});fireEvent.click(screen.getByRole('button',{name:'ثبت ارجاع‌ها'}));
 await waitFor(()=>expect(posts).toEqual([{mode:'manage',decisions:[{route_id:1,version:4,responsibility_version:9,assigned_to:7}]}]));
});
it('offers only agents eligible across exact group coverage and normalizes its single choice',async()=>{
 const posts=setup([{...route(1),ranges:[{id:20,name:'رنج',mode:'manager',agents:[{id:7,name:'اول'},{id:8,name:'مشترک'}]}]},{...route(2),ranges:[{id:20,name:'رنج',mode:'manager',agents:[{id:8,name:'مشترک'},{id:9,name:'دوم'}]}]}]);
 await screen.findByText('کارشناس: مشترک');
 expect(document.querySelector('select')).toBeNull();
 const submit=screen.getByRole('button',{name:'ثبت ارجاع‌ها'}) as HTMLButtonElement;expect(submit.disabled).toBe(false);fireEvent.click(submit);
 await waitFor(()=>expect(posts).toHaveLength(2));expect(posts[1]).toEqual({version:4,route_choices:[{preference:31,sales_range:20,districts:[1,2],assigned_to:8}]});
});
it('groups a hundred identical overlapping choices then submits one exact coverage group',async()=>{
 const posts=setup(Array.from({length:100},(_,i)=>({...route(i+1),ranges:[...route(i+1).ranges,{id:21,name:'رنج دیگر',mode:'manager',agents:people}]})));
 await waitFor(()=>expect(document.querySelectorAll('select')).toHaveLength(1));
 expect(screen.getByText('نیاز ۱ · خرید · ۱۰۰ محله')).toBeTruthy();expect(screen.getByText('نمایش محله‌ها')).toBeTruthy();
 fireEvent.change(document.querySelector('select')!,{target:{value:'20'}});fireEvent.click(screen.getByRole('button',{name:'ادامه به ارجاع نیازها'}));
 expect(document.querySelectorAll('select')).toHaveLength(1);fireEvent.change(document.querySelector('select')!,{target:{value:'7'}});fireEvent.click(screen.getByRole('button',{name:'ثبت ارجاع‌ها'}));
 await waitFor(()=>expect(posts).toHaveLength(2));expect((posts[1].route_choices as unknown[])).toHaveLength(1);
 expect(posts[1]).toEqual({version:4,route_choices:[{preference:31,sales_range:20,districts:Array.from({length:100},(_,i)=>i+1),assigned_to:7}]});
});
it('keeps overlapping option sets and actual needs separate and permits an explicit district split',async()=>{
 const overlap=(district:number,preference=31,other=21)=>({...route(district,preference),ranges:[...route(district).ranges,{id:other,name:'دیگر',mode:'manager',agents:people}]});
 setup([overlap(1),overlap(2),overlap(3,32),overlap(4,31,22)]);
 await waitFor(()=>expect(document.querySelectorAll('select')).toHaveLength(3));
 fireEvent.click(screen.getByRole('button',{name:'تفکیک محله‌ها'}));expect(document.querySelectorAll('select')).toHaveLength(4);
 const selects=document.querySelectorAll('select');fireEvent.change(selects[0],{target:{value:'20'}});fireEvent.change(selects[1],{target:{value:'21'}});
 expect(document.querySelectorAll('select')).toHaveLength(4);expect((selects[0] as HTMLSelectElement).value).toBe('20');expect((selects[1] as HTMLSelectElement).value).toBe('21');
});
it('refuses routing without persisted need identity instead of merging unknown needs',async()=>{
 const posts=setup([{deal_type:1,district:1,ranges:route(1).ranges}]);
 await screen.findByText('اطلاعات نیاز برای ارجاع معتبر نیست؛ آخرین وضعیت را دوباره دریافت کنید.');
 expect(document.querySelector('select')).toBeNull();
 expect(posts).toHaveLength(1);
});
