// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {render, cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {deriveInquiryStep} from './lib/commercialDomain';
import {useSavedNeedsRouting} from './components/useSavedNeedsRouting';
const record={id:42,code:'I-42',contact:1,contact_name:'متقاضی آزمایشی',status:'ACTIVE',stage:'matching' as const,version:5,needs_confirmed_at:'2026-11-24',has_range_routes:true,routing_ready:false};
const agents=[{id:7,name:'کارشناس اول'},{id:8,name:'کارشناس دوم'}];
const scopes=[{id:2,name:'رنج اول',mode:'manager',agents},{id:3,name:'رنج دوم',mode:'manager',agents:[{id:9,name:'کارشناس رنج دوم'}]}];
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
function Harness({changed,edit}:{changed:()=>unknown;edit?:()=>void}){return useSavedNeedsRouting('',record,true,new Map([[1,'خرید']]),new Map([[10,'۱۸ دی'],[11,'۲۲ بهمن'],[12,'محله آزمایشی']]),changed,edit);}
function setup(ranges:unknown[],selected_range?:number,fail=false){
 const changed=vi.fn();const choices:unknown[]=[];
 const fetcher=vi.fn(async(_input,init)=>{const body=JSON.parse(init.body);if(body.route_choices){choices.push(body);return new Response(JSON.stringify(fail?{detail:'ثبت انجام نشد'}:{routes:[],inquiry:{...record,version:6}}),{status:fail?409:200});}return new Response(JSON.stringify({routes:[{preference:31,deal_type:1,district:10,selected_range,ranges}],inquiry:record}));});
 vi.stubGlobal('fetch',fetcher);render(<Harness changed={changed}/>);return {changed,choices,fetcher};
}
it('chooses the overlap range first, then the consultant in a second step',async()=>{
 const {changed,choices}=setup(scopes);
 await screen.findByRole('dialog',{name:'انتخاب رنج محلات هم‌پوشان'});
 expect(screen.getByRole('button',{name:'بستن پنجره'})).toBeTruthy();
 expect(document.querySelector('select[aria-label^="کارشناس"]')).toBeNull();
 fireEvent.change(document.querySelector('select[aria-label="رنج نیاز ۱ · خرید · ۱۸ دی"]')!,{target:{value:'2'}});
 expect(choices).toHaveLength(0);
 fireEvent.click(screen.getByRole('button',{name:'ادامه به ارجاع نیازها'}));
 expect(screen.getByRole('dialog',{name:'مدیریت مسئولیت نیازها'})).toBeTruthy();
 expect(screen.queryByRole('option',{name:'کارشناس رنج دوم'})).toBeNull();
 fireEvent.change(document.querySelector('select[aria-label="کارشناس نیاز ۱ · خرید · ۱۸ دی"]')!,{target:{value:'8'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت ارجاع‌ها'}));
 await waitFor(()=>expect(changed).toHaveBeenCalledTimes(1));
 expect(choices).toEqual([{version:5,route_choices:[{preference:31,districts:[10],sales_range:2,assigned_to:8}]}]);
 expect(screen.queryByRole('dialog')).toBeNull();
});
it('skips overlap selection when the range is unique but still requires manager assignment',async()=>{
 const {choices}=setup([scopes[0]],2);
 await screen.findByRole('dialog',{name:'مدیریت مسئولیت نیازها'});
 expect(document.querySelector('select[aria-label^="رنج"]')).toBeNull();
 expect((screen.getByRole('button',{name:'ثبت ارجاع‌ها'}) as HTMLButtonElement).disabled).toBe(true);
 expect(choices).toHaveLength(0);
});
it('fixes the expert as self and automatically completes a unique valid range',async()=>{
 const {choices,changed}=setup([{id:2,name:'رنج اول',mode:'self',agents:[]}],2);
 await waitFor(()=>expect(changed).toHaveBeenCalledTimes(1));
 expect(choices).toEqual([{version:5,route_choices:[{preference:31,districts:[10],sales_range:2}]}]);
 expect(screen.queryByRole('dialog')).toBeNull();
});
it('keeps the modal and selected consultant after a failed commit',async()=>{
 const {changed}=setup([scopes[0]],2,true);
 await screen.findByRole('dialog');
 fireEvent.change(document.querySelector('select[aria-label="کارشناس نیاز ۱ · خرید · ۱۸ دی"]')!,{target:{value:'8'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت ارجاع‌ها'}));
 await screen.findByText('ثبت انجام نشد');
 expect(screen.getByRole('dialog')).toBeTruthy();expect(changed).not.toHaveBeenCalled();
 expect((document.querySelector('select[aria-label="کارشناس نیاز ۱ · خرید · ۱۸ دی"]') as HTMLSelectElement).value).toBe('8');
});

it('allows a manager to revisit a preselected overlapping range and choose its consultant',async()=>{
 const {choices}=setup(scopes,2);
 await screen.findByRole('dialog',{name:'مدیریت مسئولیت نیازها'});
 fireEvent.click(screen.getByRole('button',{name:'بازبینی انتخاب رنج'}));
 expect(screen.getByRole('dialog',{name:'انتخاب رنج محلات هم‌پوشان'})).toBeTruthy();
 fireEvent.change(document.querySelector('select[aria-label="رنج نیاز ۱ · خرید · ۱۸ دی"]')!,{target:{value:'3'}});
 fireEvent.click(screen.getByRole('button',{name:'ادامه به ارجاع نیازها'}));
 expect(screen.getByText('کارشناس: کارشناس رنج دوم')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'ثبت ارجاع‌ها'}));
 await waitFor(()=>expect(choices).toEqual([{version:5,route_choices:[{preference:31,districts:[10],sales_range:3,assigned_to:9}]}]));
});

it('keeps a stale suggested-files stage locked behind incomplete routing',()=>{
 expect(deriveInquiryStep(record)).toBe('routing');
 expect(deriveInquiryStep({...record,routing_ready:true})).toBe('matching');
});

it('identifies uncovered districts and returns to editing without submitting an assignment',async()=>{
 const edit=vi.fn();
 const fetcher=vi.fn(async()=>new Response(JSON.stringify({routes:[
  {preference:31,deal_type:1,district:10,ranges:scopes},
  {preference:31,deal_type:1,district:11,ranges:[scopes[0]]},
  {preference:31,deal_type:1,district:12,ranges:[]},
 ],inquiry:record})));
 vi.stubGlobal('fetch',fetcher);
 render(<Harness changed={vi.fn()} edit={edit}/>);
 await screen.findByRole('heading',{name:'محله‌های بدون رنج'});
 expect(screen.getByText('نیاز ۱ · خرید · محله آزمایشی')).toBeTruthy();
 expect(screen.getByText('رنج مسئول: رنج اول')).toBeTruthy();
 expect(document.querySelector('select[aria-label="رنج نیاز ۱ · خرید · ۲۲ بهمن"]')).toBeNull();
 expect((screen.getByRole('button',{name:'ادامه به ارجاع نیازها'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.click(screen.getByRole('button',{name:'بازگشت به انتخاب محله‌ها'}));
 expect(edit).toHaveBeenCalledOnce();
 expect(screen.queryByRole('dialog')).toBeNull();
 expect(fetcher).toHaveBeenCalledOnce();
});
