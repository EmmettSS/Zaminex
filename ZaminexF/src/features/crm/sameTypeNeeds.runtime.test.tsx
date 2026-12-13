// @vitest-environment jsdom
import {useState} from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {render, cleanup,fireEvent,screen,within,waitFor} from '@testing-library/react';
import {NeedsEditor,preferenceToNeedsRow,needsRowsPayload,prepareNeedsRows} from './components/NeedsEditor';
import {MatchPanel} from './components/MatchPanel';
import {IntroductionFilePicker} from './components/IntroductionFilePicker';
import {IntroductionModal} from './components/IntroductionModal';
import type {MatchResult} from './lib/commercialDomain';
vi.mock('../propertyFiles/components/PropertyFileExplorer',()=>({PropertyFileExplorer:({onSelectForInquiry}:{onSelectForInquiry:(id:number)=>void})=><button onClick={()=>onSelectForInquiry(91)}>انتخاب فایل آزمایشی</button>}));
vi.mock('../propertyFiles/components/PropertyFileDetailModal',()=>({PropertyFileDetailModal:()=>null}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const needs=[{id:11,deal_type:1,label:'نیاز ۱ · خرید · ۸۰ متر'},{id:12,deal_type:1,label:'نیاز ۲ · خرید · ۱۲۰ متر'}];
const first:MatchResult={property_file_id:91,preference:11,deal_type:1,title:'فایل مشترک',matched:true,match_percent:100,reasons:[],blockers:[],already_introduced:false};
function Editor(){const [rows,setRows]=useState([preferenceToNeedsRow({id:11,deal_type:1,min_area:80}),preferenceToNeedsRow({id:12,deal_type:1,min_area:120})]);return <><button onClick={()=>setRows([...rows].reverse())}>جابه‌جایی</button><NeedsEditor rows={rows} onChange={setRows} dealTypes={[{id:1,display_name:'خرید',family:'SALE'}]} districts={[]} propertyTypes={[]}/><output data-testid="rows">{JSON.stringify(prepareNeedsRows(rows))}</output></>;}
it('keeps saved identity and conditions separate through edit reorder remove and same-type add',()=>{
 render(<Editor/>);const groups=screen.getAllByRole('group',{name:/نیاز [12]/});
 const inputs=within(groups[0]).getAllByRole('textbox');const area=inputs.find(input=>(input as HTMLInputElement).value==='80')!;fireEvent.change(area,{target:{value:'90'}});
 fireEvent.click(screen.getByRole('button',{name:'جابه‌جایی'}));let result=JSON.parse(screen.getByTestId('rows').textContent!);expect(result.errors).toEqual([]);expect(result.payload.map((row:{id:number;min_area:number})=>[row.id,row.min_area])).toEqual([[12,120],[11,90]]);
 fireEvent.click(within(screen.getByRole('group',{name:'نیاز 1'})).getByRole('button',{name:'حذف این نیاز'}));fireEvent.click(screen.getByRole('button',{name:'افزودن نیاز مستقل'}));result=JSON.parse(screen.getByTestId('rows').textContent!);expect(result.payload[0]).toMatchObject({id:11,min_area:90});expect(result.payload[1].id).toBeNull();expect(result.payload[1].deal_type).toBe(1);
 expect(needsRowsPayload([preferenceToNeedsRow({id:11,deal_type:1}),preferenceToNeedsRow({id:12,deal_type:1})]).map(row=>row.id)).toEqual([11,12]);
});
it('marks a sole fresh replacement with explicit null identity rather than inheriting saved identity',()=>{
 const old=preferenceToNeedsRow({id:11,deal_type:1,min_area:80});
 const replacement={...old,id:undefined,min_area:'120'};
 expect(prepareNeedsRows([replacement]).payload).toEqual([expect.objectContaining({id:null,deal_type:1,min_area:120})]);
 expect(prepareNeedsRows([old]).payload[0].id).toBe(11);
});
it('shows the same listing once per need and introduces the exact selected pair',()=>{
 const introduce=vi.fn();render(<MatchPanel matches={[first,{...first,preference:12}]} requestedNeeds={needs} offerable onIntroduce={introduce}/>);
 fireEvent.click(screen.getByRole('button',{name:'معرفی'}));expect(introduce.mock.calls[0][0].preference).toBe(11);
 fireEvent.click(screen.getByRole('tab',{name:/نیاز ۲/}));fireEvent.click(screen.getByRole('button',{name:'معرفی'}));expect(introduce.mock.calls[1][0].preference).toBe(12);
});
it('requires an actual saved need choice for a manual same-type listing and preserves per-need introduced state',async()=>{
 const introduce=vi.fn();const fetcher=vi.fn(async(_input:RequestInfo | URL)=>new Response(JSON.stringify({results:[{...first,already_introduced:true},{...first,preference:12}]})));vi.stubGlobal('fetch',fetcher);
 render(<IntroductionFilePicker inquiryId={1} csrfToken="" matches={[]} requestedNeeds={needs} offerable onIntroduce={introduce}/>);
 fireEvent.click(screen.getByRole('tab',{name:'جست‌وجوی فایل‌های عرضه'}));fireEvent.click(screen.getByRole('button',{name:'انتخاب فایل آزمایشی'}));
 await screen.findByRole('dialog',{name:'انتخاب نیاز برای معرفی'});expect(introduce).not.toHaveBeenCalled();fireEvent.change(document.querySelector('select[aria-label="نیاز متقاضی برای معرفی"]')!,{target:{value:'12'}});fireEvent.click(screen.getByRole('button',{name:'ادامه معرفی برای این نیاز'}));
 await waitFor(()=>expect(introduce).toHaveBeenCalledWith(expect.objectContaining({property_file_id:91,preference:12,preference_label:needs[1].label})));expect(String(fetcher.mock.calls[1][0])).toContain('preference=12');
});
it('resets mismatch consent when the same listing is selected for a different need',async()=>{
 const props={open:true,match:{...first,matched:false,blockers:['شرط متفاوت']},onClose:vi.fn(),onConfirm:vi.fn(),busy:false};const view=render(<IntroductionModal {...props}/>);fireEvent.click(screen.getByRole('checkbox'));expect((screen.getByRole('button',{name:'ثبت معرفی'}) as HTMLButtonElement).disabled).toBe(false);view.rerender(<IntroductionModal {...props} match={{...props.match,preference:12}}/>);await waitFor(()=>expect((screen.getByRole('button',{name:'ثبت معرفی'}) as HTMLButtonElement).disabled).toBe(true));
});
it('never offers an inaccessible same-type need absent from identity-tagged results',async()=>{
 const introduce=vi.fn();vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({results:[first]}))));
 render(<IntroductionFilePicker inquiryId={1} csrfToken="" matches={[]} requestedNeeds={needs} offerable onIntroduce={introduce}/>);fireEvent.click(screen.getByRole('tab',{name:'جست‌وجوی فایل‌های عرضه'}));fireEvent.click(screen.getByRole('button',{name:'انتخاب فایل آزمایشی'}));
 await waitFor(()=>expect(introduce).toHaveBeenCalledWith(expect.objectContaining({preference:11})));expect(screen.queryByRole('dialog',{name:'انتخاب نیاز برای معرفی'})).toBeNull();expect(screen.queryByText(needs[1].label)).toBeNull();
});
it('fails closed for missing identity when several requested same-type needs exist',async()=>{
 const introduce=vi.fn();vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({results:[{...first,preference:undefined}]}))));render(<IntroductionFilePicker inquiryId={1} csrfToken="" matches={[]} requestedNeeds={needs} offerable onIntroduce={introduce}/>);fireEvent.click(screen.getByRole('tab',{name:'جست‌وجوی فایل‌های عرضه'}));fireEvent.click(screen.getByRole('button',{name:'انتخاب فایل آزمایشی'}));
 expect(await screen.findByRole('alert')).toHaveProperty('textContent','نیاز این فایل مشخص نیست؛ اطلاعات را تازه کنید و دوباره تلاش کنید.');expect(introduce).not.toHaveBeenCalled();expect(screen.queryByRole('dialog')).toBeNull();
});
