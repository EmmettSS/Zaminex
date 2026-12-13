// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import {render, cleanup, fireEvent, screen, waitFor} from '@testing-library/react';
import { IntroductionFilePicker } from './components/IntroductionFilePicker';
import { IntroductionModal } from './components/IntroductionModal';
import type { MatchResult } from './lib/commercialDomain';
vi.mock('../../shared/lib/useAttributeSchema',()=>({useBasicsCatalog:()=>({catalog:{dealTypes:[],propertyTypes:[]}})}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const special:MatchResult={property_file_id:88,title:'ملک خاص آزمایشی',matched:false,match_percent:30,reasons:[],blockers:['مبلغ یا ودیعه خارج از بودجه است'],already_introduced:false,snapshot:{}};
it('searches and selects a special listing even when automatic matching failed',async()=>{
 const onIntroduce=vi.fn();const requests:string[]=[];
 vi.stubGlobal('fetch',vi.fn(async(input)=>{const url=String(input);requests.push(url);return new Response(JSON.stringify(url.includes('available-listings')?{results:[special],next:null,count:1}:{count:1,results:[{id:88,title:special.title,dealTypeName:'sale',consultantName:'آزمایشی',channel:'WEBSITE',area:120,salePrice:1000000}]}));}));
 render(<IntroductionFilePicker inquiryId={42} csrfToken="" matches={[]} matchesError="failed" offerable onIntroduce={onIntroduce}/>);
 fireEvent.click(screen.getByRole('tab',{name:'جست‌وجوی فایل‌های عرضه'}));
 await screen.findByText('ملک خاص آزمایشی');
 expect(requests.some(url=>url.startsWith('/property-files/api/property-files/explore/') && new URL(url,'http://localhost').searchParams.get('inquiry_id')==='42')).toBe(true);
 fireEvent.click(screen.getByRole('button',{name:'معرفی به این متقاضی'}));
 await waitFor(()=>expect(onIntroduce).toHaveBeenCalledWith(special));
 expect(requests.some(url=>url.includes('available-listings/?listing_id=88'))).toBe(true);
});
it('shows mismatches before confirmation and resets consent on a different file',async()=>{
 const props={open:true,match:special,onClose:vi.fn(),onConfirm:vi.fn(),busy:false};
 const view=render(<IntroductionModal {...props}/>);
 expect(screen.getByText('مبلغ یا ودیعه خارج از بودجه است')).toBeTruthy();
 const save=screen.getByRole('button',{name:'ثبت معرفی'}) as HTMLButtonElement;
 expect(save.disabled).toBe(true);fireEvent.click(screen.getByRole('checkbox'));expect(save.disabled).toBe(false);
 view.rerender(<IntroductionModal {...props} match={{...special,property_file_id:89}}/>);
 await waitFor(()=>expect(save.disabled).toBe(true));
});
it('keeps a search failure distinct from an empty result',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({detail:'technical'}),{status:500})));
 render(<IntroductionFilePicker inquiryId={42} csrfToken="" matches={[]} offerable/>);
 fireEvent.click(screen.getByRole('tab',{name:'جست‌وجوی فایل‌های عرضه'}));
 expect(await screen.findByRole('alert')).toBeTruthy();expect(screen.queryByText(/عرضه‌ای با این جست‌وجو پیدا نشد/)).toBeNull();
});

it('opens the shared file details from matching and never shows the unrelated ticket form',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({id:88,title:special.title,attributes:[],consultantName:'آزمایشی',salePrice:1000000}))));
 render(<IntroductionFilePicker inquiryId={42} csrfToken="" matches={[special]} offerable/>);
 fireEvent.click(screen.getByRole('button',{name:'مشاهده فایل'}));
 await screen.findByText('این فایل برای همین درخواست بررسی می‌شود؛ پیش از ثبت معرفی، شرایط و تفاوت‌ها نمایش داده می‌شوند.');
 expect(screen.getByRole('button',{name:'معرفی به این متقاضی'})).toBeTruthy();
 expect(screen.queryByText('معرفی / استعلام به مشتری')).toBeNull();
});
