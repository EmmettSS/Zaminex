// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {render, cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {PropertyFileActivityCard} from './components/PropertyFileActivityCard';
import {PropertyFileExplorer} from '../propertyFiles/components/PropertyFileExplorer';
vi.mock('../../shared/lib/useAttributeSchema',()=>({useBasicsCatalog:()=>({catalog:{dealTypes:[],propertyTypes:[]}})}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('shows the real image and preserves actions underneath with a missing-image fallback',()=>{
 const file={id:12,title:'ملک قابل تشخیص',imageUrl:'/media/property.jpg',area:120,city:'ساری',district:'آزادی'};
 render(<PropertyFileActivityCard file={file}><button>ثبت پیگیری</button></PropertyFileActivityCard>);
 const image=screen.getByRole('img',{name:'ملک قابل تشخیص'});
 expect(image.getAttribute('src')).toBe('/media/property.jpg');
 expect(screen.getByRole('button',{name:'ثبت پیگیری'})).toBeTruthy();
 fireEvent.error(image);
 expect(screen.getByText('بدون تصویر')).toBeTruthy();
 expect(screen.queryByRole('img')).toBeNull();
});
it('sends typed amount bounds in toman with the inquiry context to server search',async()=>{
 const requests:string[]=[];
 vi.stubGlobal('fetch',vi.fn(async(input)=>{requests.push(String(input));return new Response(JSON.stringify({count:0,results:[],next:null}));}));
 render(<PropertyFileExplorer navigate={vi.fn()} inquiryId={61}/>);
 await waitFor(()=>expect(requests.length).toBeGreaterThan(0));
 fireEvent.click(screen.getByRole('button',{name:/فیلترها/}));
 fireEvent.click(screen.getByRole('button',{name:'بازه مبلغ کل'}));
 fireEvent.change(screen.getByRole('textbox',{name:'حداقل مبلغ کل (تومان)'}),{target:{value:'1000000'}});
 fireEvent.change(screen.getByRole('textbox',{name:'حداکثر مبلغ کل (تومان)'}),{target:{value:'5000000'}});
 fireEvent.click(screen.getByRole('button',{name:'اعمال'}));
 fireEvent.click(screen.getByRole('button',{name:'جست‌وجو',exact:true}));
 await waitFor(()=>expect(requests.some(url=>{const params=new URL(url,'http://localhost').searchParams;return params.get('saleMin')==='1000000'&&params.get('saleMax')==='5000000'&&params.get('inquiry_id')==='61';})).toBe(true));
});
it('opens read-only details for the exact file without a new introduction form',async()=>{
 const requests:string[]=[];
 vi.stubGlobal('fetch',vi.fn(async(input)=>{requests.push(String(input));return new Response(JSON.stringify({id:12,title:'ملک قابل تشخیص',attributes:[],propertyAttributeDetails:[{name:'parking',displayName:'پارکینگ',dataType:'boolean',isFacility:true,value:false}],attributeDetails:[],consultantName:'آزمایشی',salePrice:1000000}));}));
 render(<PropertyFileActivityCard file={{id:12,title:'ملک قابل تشخیص'}} navigate={vi.fn()}><button>ثبت پیگیری</button></PropertyFileActivityCard>);
 fireEvent.click(screen.getByRole('button',{name:'جزئیات فایل'}));
 expect(await screen.findByRole('dialog',{name:'جزئیات فایل عرضه'})).toBeTruthy();
 expect(await screen.findByText('پارکینگ: ندارد')).toBeTruthy();
 await waitFor(()=>expect(requests.some(path=>path.includes('/12/'))).toBe(true));
 expect(screen.queryByText('معرفی / استعلام به مشتری')).toBeNull();
 expect(screen.queryByRole('button',{name:'معرفی به این متقاضی'})).toBeNull();
});
it.each([['UNAVAILABLE','خارج از محدوده معرفی'],['SUPERSEDED','این ملک دوباره معرفی شده است']])('shows a non-actionable %s card', (state,label) => {
 render(<PropertyFileActivityCard file={{id:12,title:'ملک آزمایشی',imageUrl:'/test.jpg'}} introductionState={state} navigate={vi.fn()}><button>ثبت پیگیری</button></PropertyFileActivityCard>);
 expect(screen.getByText(label)).toBeTruthy();
 expect(screen.queryByRole('button')).toBeNull();
 expect(screen.getByAltText('ملک آزمایشی').getAttribute('src')).toBe('/test.jpg');
 expect(screen.getByText('ملک آزمایشی')).toBeTruthy();
});

it.each(['NEGOTIATION','CONTRACT'])('keeps own %s image and read-only detail action', state => {
 render(<PropertyFileActivityCard file={{id:12,title:'ملک آزمایشی',imageUrl:'/test.jpg'}} introductionState={state} navigate={vi.fn()}><button>ثبت پیگیری</button></PropertyFileActivityCard>);
 expect(screen.getByRole('img',{name:'ملک آزمایشی'})).toBeTruthy();
 expect(screen.getByRole('button',{name:'جزئیات فایل'})).toBeTruthy();
 expect(screen.queryByRole('button',{name:'ثبت پیگیری'})).toBeNull();
 expect(screen.getByText(/این ملک در همین پرونده به مرحله/)).toBeTruthy();
});
it('explains a negotiation lock and hides its actions',()=>{
 render(<PropertyFileActivityCard file={{id:12,title:'ملک آزمایشی'}} introductionState="UNAVAILABLE" availabilityMessage="فعلاً در حال مذاکره است" navigate={vi.fn()}><button>ثبت پیگیری</button></PropertyFileActivityCard>);
 expect(screen.getByText('فعلاً در حال مذاکره است')).toBeTruthy();
 expect(screen.queryByRole('button',{name:'ثبت پیگیری'})).toBeNull();
});
it('loads own negotiation details with the inquiry context',async()=>{
 const requests:string[]=[];
 vi.stubGlobal('fetch',vi.fn(async(input)=>{requests.push(String(input));return new Response(JSON.stringify({id:12,title:'ملک آزمایشی',images:[],attributes:[],amenities:[]}));}));
 render(<PropertyFileActivityCard file={{id:12,title:'ملک آزمایشی'}} introductionState="NEGOTIATION" inquiryId={61} navigate={vi.fn()}><span/></PropertyFileActivityCard>);
 fireEvent.click(screen.getByRole('button',{name:'جزئیات فایل'}));
 await waitFor(()=>expect(requests.some(url=>url.includes('/explore/12/?inquiry_id=61'))).toBe(true));
});
