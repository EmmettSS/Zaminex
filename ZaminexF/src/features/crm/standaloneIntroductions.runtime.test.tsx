// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen} from '@testing-library/react';
import {Introductions} from './pages/IntroductionsPage';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
function statusSelect(root: ParentNode) {
 return Array.from(root.querySelectorAll("select")).find(select => Array.from(select.options).some(option => option.value === "CLOSED"))!;
}
async function renderAll(element: Parameters<typeof render>[0]) {
 const mounted = render(element);
 await screen.findByRole("combobox", {name:"وضعیت معرفی"});
 fireEvent.change(statusSelect(mounted.container), {target:{value:''}});
 return mounted;
}
const intros=[{id:1,inquiry:11,inquiry_code:'I-1',property_file:91,property_file_title:'ملک آزمایشی اول',contact_name:'متقاضی اول',buyer_consultant_name:'مشاور خریدار آزمایشی',seller_consultant_name:'مشاور ملک آزمایشی',status:'OPEN',customer_interest:'INTERESTED',version:1},{id:2,inquiry:12,inquiry_code:'I-2',property_file:92,property_file_title:'ملک آزمایشی دوم',contact_name:'متقاضی دوم',status:'CLOSED',customer_interest:'NOT_INTERESTED',version:1}];
const json=(data:unknown)=>new Response(JSON.stringify(data));
function api(crossCycle=false){const fetch=vi.fn(async(input:any,init?:any)=>{const path=String(input).split('?')[0];
 if(init?.method==='POST')return json({id:7});
 if(path==='/crm/api/introductions/2/')return json(intros[1]);
 if(path==='/crm/api/introductions/')return json({results:intros,next:null});
 if(path==='/crm/api/viewings/')return json({results:[{id:3,introduction:crossCycle?999:1,inquiry_id:11,property_file_card:{id:91},result:'PENDING',scheduled_at:'2026-11-10T05:30:00Z',version:1},{id:4,introduction:2,result:'CANCELLED',scheduled_at:'2026-11-10T05:30:00Z',version:1}],next:null});
 return json({results:[],next:null});});vi.stubGlobal('fetch',fetch);return fetch;}
it('uses shared introduction actions, blocks duplicate live viewings and opens follow-up as a modal',async()=>{
 api();await renderAll(<Introductions csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="7"/>);
 expect(await screen.findByText('متقاضی: متقاضی اول')).toBeTruthy();expect(screen.getByText('مشاور خریدار آزمایشی')).toBeTruthy();expect(screen.getByText('مشاور ملک آزمایشی')).toBeTruthy();
 fireEvent.click(await screen.findByRole('button',{name:/I-1/}));
 expect((screen.getByRole('button',{name:'بازدید ثبت شده'}) as HTMLButtonElement).disabled).toBe(true);
 expect(screen.queryByRole('button',{name:'ثبت زمان بازدید'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'ثبت پیگیری'}));expect(screen.getByRole('dialog',{name:'ثبت پیگیری معرفی'})).toBeTruthy();
});
it('does not offer feedback or viewing creation on a closed rejected introduction',async()=>{
 api();await renderAll(<Introductions csrfToken="" navigate={vi.fn()} role="consultant"/>);
 fireEvent.click(await screen.findByRole('button',{name:/I-2/}));
 expect(screen.queryByRole('button',{name:'بدون علاقه'})).toBeNull();expect(screen.queryByRole('button',{name:'ثبت بازدید'})).toBeNull();expect(screen.queryByText('بازدید · لغوشده')).toBeNull();
});
it('opens an exact linked introduction instead of filtering the list by an unrelated inquiry id',async()=>{
 const fetch=api();await renderAll(<Introductions csrfToken="" navigate={vi.fn()} role="consultant" initialRecordId="2"/>);
 await screen.findByRole('heading',{name:'ملک آزمایشی دوم',level:2});
 expect(fetch.mock.calls.some(call=>String(call[0]).startsWith('/crm/api/introductions/2/'))).toBe(true);
 expect(fetch.mock.calls.some(call=>String(call[0]).includes('inquiry=2'))).toBe(false);
});

it('recognizes an existing viewing from an older introduction cycle using its request and file',async()=>{
 api(true);await renderAll(<Introductions csrfToken="" navigate={vi.fn()} role="consultant"/>);fireEvent.click(await screen.findByRole('button',{name:/I-1/}));expect((screen.getByRole('button',{name:'بازدید ثبت شده'}) as HTMLButtonElement).disabled).toBe(true);
});

 it('does not display previous-cycle viewing history as a viewing of the new introduction',async()=>{
 const fetch=api(true);const original=fetch.getMockImplementation()!;fetch.mockImplementation(async(input:any,init?:any)=>String(input).startsWith('/crm/api/viewings/')?json({results:[{id:8,introduction:999,inquiry_id:11,property_file_card:{id:91},result:'CANCELLED',scheduled_at:'2026-11-10T05:30:00Z'}],next:null}):original(input,init));
 await renderAll(<Introductions csrfToken="" navigate={vi.fn()} role="consultant"/>);
 fireEvent.click(await screen.findByRole('button',{name:/I-1/}));
 expect(await screen.findByText('بازدیدی ثبت نشده است.')).toBeTruthy();
 expect(screen.queryByText('بازدید · لغوشده')).toBeNull();
 expect(screen.getByRole('button',{name:'ثبت بازدید'})).toBeTruthy();
 });

it('groups introductions by their request while keeping the all view available',async()=>{
 api();await renderAll(<Introductions csrfToken="" navigate={vi.fn()} role="consultant"/>);
 await screen.findByRole('button',{name:/I-1/});
 fireEvent.click(screen.getByRole('button',{name:'به تفکیک پرونده'}));
 expect(screen.getByRole('heading',{name:/متقاضی اول · I-1/})).toBeTruthy();
 expect(screen.getByRole('heading',{name:/متقاضی دوم · I-2/})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'همه',exact:true}));
 expect(screen.getByRole('list',{name:'فهرست معرفی‌ها'})).toBeTruthy();
});

it('shows current negotiation progress in the history row and detail modal',async()=>{
 const fetch=api();const original=fetch.getMockImplementation()!;
 fetch.mockImplementation(async(input:any,init?:any)=>String(input).startsWith('/crm/api/deals/')?json({results:[{id:8,introduction:1,stage:'NEGOTIATION'}],next:null}):original(input,init));
 await renderAll(<Introductions csrfToken="" navigate={vi.fn()} role="consultant"/>);
 expect(await screen.findByText('در حال مذاکره')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:/I-1/}));
 expect(screen.getAllByText('در حال مذاکره')).toHaveLength(2);
});

it('opens the exact viewing in its dedicated calendar without opening the introduction',async()=>{
 api();const navigate=vi.fn();await renderAll(<Introductions csrfToken="" navigate={navigate} role="consultant"/>);
 fireEvent.click(await screen.findByRole('button',{name:'مشاهده جزئیات بازدید در تقویم'}));
 expect(navigate).toHaveBeenCalledWith('crm-viewings',3);
 expect(screen.queryByRole('dialog',{name:'جزئیات معرفی'})).toBeNull();
});

it('links negotiation and contract timeline stages to their exact dedicated records',async()=>{
 const fetch=api();const original=fetch.getMockImplementation()!;let stage='NEGOTIATION';
 fetch.mockImplementation(async(input:any,init?:any)=>String(input).startsWith('/crm/api/deals/')?json({results:[{id:8,introduction:1,stage}],next:null}):String(input).startsWith('/crm/api/contracts/')?json({results:[{id:12,deal:8}],next:null}):original(input,init));
 const navigate=vi.fn();const mounted=await renderAll(<Introductions csrfToken="" navigate={navigate} role="consultant"/>);
 fireEvent.click(await screen.findByRole('button',{name:'در حال مذاکره'}));expect(navigate).toHaveBeenLastCalledWith('crm-deals',8);
 mounted.unmount();stage='CONTRACT';await renderAll(<Introductions csrfToken="" navigate={navigate} role="consultant"/>);
 fireEvent.click(await screen.findByRole('button',{name:'تنظیم قرارداد'}));expect(navigate).toHaveBeenLastCalledWith('crm-contracts',12);
});


it('uses server stage status even when related visits and deals are unavailable', async () => {
 const fetch = api();
 const original = fetch.getMockImplementation()!;
 fetch.mockImplementation(async (input, init) => String(input).startsWith('/crm/api/introductions/?')
  ? json({results:[{...intros[0], stage_is_open:false}, {...intros[0], id:5, inquiry_code:'I-5', stage_is_open:true}],next:null})
  : original(input, init));
 render(<Introductions csrfToken="" navigate={vi.fn()} role="consultant"/>);
 await screen.findByRole('button',{name:/I-5/});
 expect(screen.queryByRole('button',{name:/I-1/})).toBeNull();
 fireEvent.change(statusSelect(document), {target:{value:'CLOSED'}});
 await screen.findByRole('button',{name:/I-1/});
 expect(screen.queryByRole('button',{name:/I-5/})).toBeNull();
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
