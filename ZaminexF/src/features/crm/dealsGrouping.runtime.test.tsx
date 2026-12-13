// @vitest-environment jsdom
import {afterEach,it,expect,vi} from 'vitest';
import {screen,fireEvent,within,cleanup} from '@testing-library/react';
import {Deals} from './pages/DealsPage';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const rows=[{id:1,inquiry:11,inquiry_code:'I-11',contact_name:'متقاضی اول',property_file_title:'ملک اول',property_file_card:{id:91,imageUrl:'/media/properties/images/first.png'},stage:'NEGOTIATION'},{id:2,inquiry:11,inquiry_code:'I-11',contact_name:'متقاضی اول',property_file_title:'ملک دوم',stage:'CONTRACT'},{id:3,inquiry:12,inquiry_code:'I-12',contact_name:'متقاضی دوم',property_file_title:'ملک سوم',stage:'NEGOTIATION'}];
function setup(){vi.stubGlobal('fetch',vi.fn(async input=>new Response(JSON.stringify({results:String(input).startsWith('/crm/api/deals/')?rows:[],next:null}))));render(<Deals csrfToken="" navigate={vi.fn()}/>);}
it('filters all negotiations by stage without changing case-specific filters',async()=>{
 setup();await screen.findByRole('button',{name:'مشاهده مذاکره ملک اول'});
 fireEvent.click(within(screen.getByRole('group',{name:'مرحله همه مذاکرات'})).getByRole('button',{name:/^قرارداد/}));
 expect(screen.queryByRole('button',{name:'مشاهده مذاکره ملک اول'})).toBeNull();expect(screen.getByRole('button',{name:'مشاهده مذاکره ملک دوم'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'به تفکیک پرونده'}));
 expect(screen.getByRole('button',{name:'مشاهده مذاکره ملک اول'})).toBeTruthy();expect(screen.getByRole('button',{name:'مشاهده مذاکره ملک سوم'})).toBeTruthy();
});
it('keeps each case filter independent and preserves it across views',async()=>{
 setup();await screen.findByRole('button',{name:'مشاهده مذاکره ملک اول'});fireEvent.click(screen.getByRole('button',{name:'به تفکیک پرونده'}));
 const first=screen.getByRole('region',{name:'پرونده I-11'});const second=screen.getByRole('region',{name:'پرونده I-12'});
 fireEvent.click(within(first).getByRole('button',{name:/^قرارداد/}));
 expect(within(first).queryByRole('button',{name:'مشاهده مذاکره ملک اول'})).toBeNull();expect(within(second).getByRole('button',{name:'مشاهده مذاکره ملک سوم'})).toBeTruthy();
 fireEvent.click(within(second).getByRole('button',{name:/^قرارداد/}));expect(within(second).getByText('در این مرحله برای این پرونده مذاکره‌ای نیست.')).toBeTruthy();
 fireEvent.click(within(screen.getByRole('group',{name:'نمایش مذاکرات'})).getByRole('button',{name:'همه',exact:true}));
 fireEvent.click(screen.getByRole('button',{name:'به تفکیک پرونده'}));
 expect(screen.queryByRole('button',{name:'مشاهده مذاکره ملک اول'})).toBeNull();expect(screen.getByRole('button',{name:'مشاهده مذاکره ملک دوم'})).toBeTruthy();
});

it('opens a dedicated detail view and returns to the same filtered case list',async()=>{
 setup();await screen.findByRole('button',{name:'مشاهده مذاکره ملک اول'});
 expect(screen.getByRole('img',{name:'ملک اول'}).getAttribute('src')).toBe('/media/properties/images/first.png');
 expect(screen.queryByText('یک مذاکره را انتخاب کنید.')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'به تفکیک پرونده'}));
 const first=screen.getByRole('region',{name:'پرونده I-11'});
 fireEvent.click(within(first).getByRole('button',{name:/^قرارداد/}));
 fireEvent.click(screen.getByRole('button',{name:'مشاهده مذاکره ملک دوم'}));
 expect(screen.queryByRole('dialog')).toBeNull();
 expect(screen.getByRole('heading',{name:'جزئیات مذاکره'})).toBeTruthy();
 expect(screen.getByRole('heading',{name:'ملک دوم'})).toBeTruthy();
 expect(screen.queryByRole('group',{name:'نمایش مذاکرات'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'بازگشت به مذاکرات'}));
 expect(screen.queryByRole('dialog')).toBeNull();expect(screen.queryByRole('button',{name:'مشاهده مذاکره ملک اول'})).toBeNull();
 expect(screen.getByRole('button',{name:'مشاهده مذاکره ملک دوم'})).toBeTruthy();
});

it('loads a direct negotiation link and returns to the negotiations route',async()=>{
 const fetch=vi.fn(async input=>new Response(JSON.stringify(String(input).split('?')[0]==='/crm/api/deals/2/'?rows[1]:{results:[],next:null})));vi.stubGlobal('fetch',fetch);
 const navigate=vi.fn();render(<Deals csrfToken="" navigate={navigate} recordId="2"/>);
 expect(await screen.findByRole('heading',{name:'ملک دوم'})).toBeTruthy();
 expect(screen.queryByRole('group',{name:'نمایش مذاکرات'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'بازگشت به مذاکرات'}));
 expect(navigate).toHaveBeenCalledWith('crm-deals');
 expect(screen.getByRole('group',{name:'نمایش مذاکرات'})).toBeTruthy();
});

it('separates the session, parties and alternative outcomes with a required rejection reason',async()=>{
 setup();fireEvent.click(await screen.findByRole('button',{name:'مشاهده مذاکره ملک اول'}));
 expect(screen.getByRole('region',{name:'جلسه مذاکره'})).toBeTruthy();
 expect(screen.getByRole('region',{name:'طرفین مذاکره'})).toBeTruthy();
 const result=screen.getByRole('region',{name:'ثبت نتیجه مذاکره'});
 const reject=within(result).getByRole('button',{name:'ثبت عدم توافق'}) as HTMLButtonElement;
 expect(reject.disabled).toBe(false);
 fireEvent.click(reject);
 const dialog=screen.getByRole('dialog',{name:'ثبت عدم توافق'});
 fireEvent.click(within(dialog).getByRole('button',{name:'ثبت نتیجه'}));
 expect(within(dialog).getByRole('textbox',{name:'دلیل عدم توافق'}).getAttribute('aria-invalid')).toBe('true');
 fireEvent.change(within(dialog).getByRole('textbox',{name:'دلیل عدم توافق'}),{target:{value:'اختلاف بر سر مبلغ'}});
 expect(within(dialog).getByRole('textbox',{name:'دلیل عدم توافق'}).getAttribute('aria-invalid')).toBe('false');
 fireEvent.click(within(dialog).getByRole('button',{name:'انصراف'}));
 expect(within(result).getByRole('button',{name:'ثبت توافق'})).toBeTruthy();
 expect(screen.queryByRole('button',{name:'رفتن به قراردادها'})).toBeNull();
});

it('uses the shared simple result form without offering contract preparation',async()=>{
 const simple={...rows[0],version:1,result_only:true};
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({results:[simple],next:null}))));
 render(<Deals csrfToken="" navigate={vi.fn()}/>);
 fireEvent.click(await screen.findByRole('button',{name:'مشاهده مذاکره ملک اول'}));
 expect(screen.queryByRole('button',{name:'ثبت توافق'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'ثبت نتیجه'}));
 expect(screen.getByRole('dialog',{name:'ثبت نتیجه قرار'})).toBeTruthy();
 expect(screen.getByRole('radio',{name:'موفق',exact:true})).toBeTruthy();
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
