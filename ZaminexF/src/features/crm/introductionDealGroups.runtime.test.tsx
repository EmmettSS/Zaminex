import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {InquiryRegisterPage} from './pages/InquiryRegisterPage';
import {Inquiries} from './pages/InquiriesPage';
import {PermissionProvider} from '../../shared/lib/permissions';
import {cleanup,fireEvent,screen} from '@testing-library/react';
import {IntroductionDealGroups} from './components/IntroductionDealGroups';
afterEach(()=>{cleanup();vi.unstubAllGlobals();window.localStorage.clear();});
const sale={id:1,property_file_card:{propertyId:10,dealTypeId:1,dealTypeDisplay:'فروش'}};
const rent={id:2,property_file_card:{propertyId:10,dealTypeId:2,dealTypeDisplay:'رهن و اجاره'}};
it('separates offers on the same property by transaction with accessible tabs',()=>{
 render(<IntroductionDealGroups rows={[sale,rent]}>{item=><p>{`معرفی ${item.id}`}</p>}</IntroductionDealGroups>);
 const sales=screen.getByRole('tab',{name:/فروش/});
 expect(sales.getAttribute('aria-selected')).toBe('true');
 expect(screen.getByText('معرفی 1')).toBeTruthy();
 expect(screen.queryByText('معرفی 2')).toBeNull();
 fireEvent.keyDown(sales,{key:'ArrowLeft'});
 expect(screen.getByRole('tab',{name:/رهن و اجاره/}).getAttribute('aria-selected')).toBe('true');
 expect(screen.getByText('معرفی 2')).toBeTruthy();
 expect(screen.queryByText('معرفی 1')).toBeNull();
});
it('uses distinct transaction ids even if their names match and recovers after filtering',()=>{
 const other={...rent,property_file_card:{...rent.property_file_card,dealTypeDisplay:'فروش'}};
 const {rerender}=render(<IntroductionDealGroups rows={[sale,other]}>{item=><p>{`معرفی ${item.id}`}</p>}</IntroductionDealGroups>);
 fireEvent.click(screen.getAllByRole('tab')[1]);
 rerender(<IntroductionDealGroups rows={[sale]}>{item=><p>{`معرفی ${item.id}`}</p>}</IntroductionDealGroups>);
 expect(screen.getByText('معرفی 1')).toBeTruthy();
 expect(screen.queryByRole('tablist')).toBeNull();
});

it.each(['register','detail'])('groups the actual inquiry introduction cards in %s without merging the same property',async(view)=>{
 const cards=[sale,rent].map(row=>({...row,inquiry:26,status:'OPEN',customer_interest:'UNKNOWN',property_file:row.id,property_file_title:`عرضه آزمایشی ${row.id}`,introduction_state:'AVAILABLE',property_file_card:{...row.property_file_card,id:row.id,title:`عرضه آزمایشی ${row.id}`}}));
 vi.stubGlobal('fetch',vi.fn(async(input)=>{
  const path=String(input).split('?')[0];
  const value=path==='/crm/api/inquiries/26/'?{id:26,code:'ZF-TEST',version:1,status:'ACTIVE',stage:'introductions',lead_status:'ACCEPTED',needs_confirmed_at:'2026-11-25',routing_ready:true,preferences:[]}:path==='/crm/api/introductions/'?cards:path.includes('registration-options')?{restricted:false,ranges:[]}:[];
  return new Response(JSON.stringify(value));
 }));
 render(<PermissionProvider permissions={['inquiry.view','introduction.view']}>{view==='register'?<InquiryRegisterPage csrfToken="" role="consultant" currentUserId="7" recordId="26" navigate={()=>undefined}/>:<Inquiries csrfToken="" role="consultant" currentUserId="7" initialRecordId="26" navigate={()=>undefined}/>}</PermissionProvider>);
 fireEvent.click(await screen.findByRole('tab',{name:/رهن و اجاره/}));
 expect(screen.getByRole('tab',{name:/رهن و اجاره/}).getAttribute('aria-selected')).toBe('true');
 expect(screen.getByText('عرضه آزمایشی 2')).toBeTruthy();
 expect(screen.queryByText('عرضه آزمایشی 1')).toBeNull();
});

it.each(['register','detail'])('keeps same-type need tabs and comparison scoped in actual %s entrypoint',async(view)=>{
 const cards=[11,12,12].map((preference,index)=>({id:index+1,preference,inquiry:26,status:'OPEN',customer_interest:'UNKNOWN',property_file:index+1,property_file_title:`عرضه نیاز ${preference}-${index}`,introduction_state:'AVAILABLE',property_file_card:{id:index+1,propertyId:index+1,dealTypeId:1,dealTypeDisplay:'فروش',title:`عرضه نیاز ${preference}-${index}`}}));
 vi.stubGlobal('fetch',vi.fn(async input=>{
  const path=String(input).split('?')[0];
  const value=path==='/crm/api/inquiries/26/'?{id:26,code:'ZF-TEST',version:1,status:'ACTIVE',stage:'introductions',lead_status:'ACCEPTED',needs_confirmed_at:'2026-11-25',routing_ready:true,preferences:[{id:11,need_number:2,deal_type_name:'فروش'},{id:12,need_number:4,deal_type_name:'فروش'}]}:path==='/crm/api/introductions/'?cards:path.includes('registration-options')?{restricted:false,ranges:[]}:[];
  return new Response(JSON.stringify(value));
 }));
 render(<PermissionProvider permissions={['inquiry.view','introduction.view','introduction.manage']}>{view==='register'?<InquiryRegisterPage csrfToken="" role="consultant" currentUserId="7" recordId="26" navigate={()=>undefined}/>:<Inquiries csrfToken="" role="consultant" currentUserId="7" initialRecordId="26" navigate={()=>undefined}/>}</PermissionProvider>);
 fireEvent.click(await screen.findByRole('tab',{name:/نیاز ۴/}));
 expect(screen.getByText('عرضه نیاز 12-1')).toBeTruthy();
 expect(screen.queryByText('عرضه نیاز 11-0')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'مقایسه فایل‌ها'}));
 expect(screen.getByRole('checkbox',{name:'عرضه نیاز 12-1'})).toBeTruthy();
 expect(screen.queryByRole('checkbox',{name:'عرضه نیاز 11-0'})).toBeNull();
});
