// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {render, cleanup,fireEvent,screen,waitFor,within} from '@testing-library/react';
import {InquiryDealResult} from './InquiryDealResult';
import {useState} from 'react';
vi.mock('../../../shared/components/ui/JalaliDateTimeInput',()=>({JalaliDateTimeInput:({label,value,onChange}:any)=><label>{label}<input aria-label={label} value={value} onChange={e=>onChange(e.target.value)}/></label>}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('preserves deal-specific input after conflict and requires explicit refreshed-state review',async()=>{
 const fetcher=vi.fn(async()=>new Response(JSON.stringify({detail:'اطلاعات تغییر کرده است'}),{status:409}));vi.stubGlobal('fetch',fetcher);
 const changed=vi.fn();
 function Page(){const [version,setVersion]=useState(1);return <InquiryDealResult deal={{id:9,version,stage:'NEGOTIATION',property_file_title:'ملک آزمون'}} csrfToken="" onClose={vi.fn()} onChanged={changed} onRefresh={async()=>{setVersion(2);}}/>;}
 render(<Page/>);const dialog=screen.getByRole('dialog');
 fireEvent.change(within(dialog).getByRole('textbox',{name:'دلیل عدم توافق'}),{target:{value:'دلیل محفوظ'}});
 fireEvent.change(within(dialog).getByLabelText('موعد ادامه جست‌وجو'),{target:{value:'2099-12-01T09:00:00+03:30'}});
 fireEvent.click(within(dialog).getByRole('button',{name:'ثبت نتیجه'}));
 await screen.findByText(/اطلاعات مذاکره تغییر کرده است/);
 expect((screen.getByRole('textbox',{name:'دلیل عدم توافق'}) as HTMLTextAreaElement).value).toBe('دلیل محفوظ');
 expect((screen.getByRole('button',{name:'ثبت نتیجه'}) as HTMLButtonElement).disabled).toBe(true);
 expect(fetcher).toHaveBeenCalledTimes(1);expect(changed).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'دریافت وضعیت تازه و بازبینی'}));
 const review=await screen.findByRole('checkbox',{name:'وضعیت تازه را بازبینی کردم'});
 expect((screen.getByRole('button',{name:'ثبت نتیجه'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.click(review);expect((screen.getByRole('button',{name:'ثبت نتیجه'}) as HTMLButtonElement).disabled).toBe(false);
 expect(fetcher).toHaveBeenCalledTimes(1);
});
it('keeps each selected deal reason separate and restores trigger focus on cancel',async()=>{
 function Page(){const [id,setId]=useState<number|null>(null);return <><button onClick={()=>setId(1)}>اول</button><button onClick={()=>setId(2)}>دوم</button><InquiryDealResult deal={id?{id,version:1,stage:'NEGOTIATION'}:null} csrfToken="" onClose={()=>setId(null)} onChanged={vi.fn()} onRefresh={vi.fn()}/></>;}
 render(<Page/>);const first=screen.getByRole('button',{name:'اول'});first.focus();fireEvent.click(first);
 fireEvent.change(screen.getByRole('textbox',{name:'دلیل عدم توافق'}),{target:{value:'فقط اول'}});
 fireEvent.click(screen.getByRole('button',{name:'انصراف'}));
 expect(screen.getByRole('dialog',{name:'کنارگذاشتن نتیجه ثبت‌نشده'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'ادامه ویرایش این فرم'}));
 expect((screen.getByRole('textbox',{name:'دلیل عدم توافق'}) as HTMLTextAreaElement).value).toBe('فقط اول');
 fireEvent.click(screen.getByRole('button',{name:'انصراف'}));
 fireEvent.click(screen.getByRole('button',{name:'کنارگذاشتن این فرم'}));await waitFor(()=>expect(document.activeElement).toBe(first));
 fireEvent.click(screen.getByRole('button',{name:'دوم'}));expect((screen.getByRole('textbox',{name:'دلیل عدم توافق'}) as HTMLTextAreaElement).value).toBe('');
});

it('protects a parent draft even when the result modal is pristine',async()=>{
 const {act}=await import('@testing-library/react');const {requestAppNavigation}=await import('../../../shared/lib/appNavigationGuard');
 const proceed=vi.fn();render(<InquiryDealResult externalDirty deal={{id:1,version:1,stage:'NEGOTIATION'}} csrfToken="" onClose={vi.fn()} onChanged={vi.fn()} onRefresh={vi.fn()}/>);
 act(()=>{expect(requestAppNavigation(proceed)).toBe(false);});
 expect(screen.getByRole('dialog',{name:'تغییرات ثبت نشده'})).toBeTruthy();expect(proceed).not.toHaveBeenCalled();
});

it('does not install a second navigation guard while its modal is closed',async()=>{
 const {act}=await import('@testing-library/react');const {InquiryDraftGuard}=await import('./InquiryDraftGuard');const {requestAppNavigation}=await import('../../../shared/lib/appNavigationGuard');
 render(<><InquiryDraftGuard dirty busy={false}/><InquiryDealResult externalDirty deal={null} csrfToken="" onClose={vi.fn()} onChanged={vi.fn()} onRefresh={vi.fn()}/></>);
 act(()=>{requestAppNavigation(vi.fn());});
 expect(screen.getAllByRole('dialog',{name:'تغییرات ثبت نشده',hidden:true})).toHaveLength(1);
});

it.each(['موفق'])('records a simple %s result with only a description',async(outcome)=>{
 const fetcher=vi.fn(async()=>new Response(JSON.stringify({id:9})));vi.stubGlobal('fetch',fetcher);
 const changed=vi.fn(async()=>{});const close=vi.fn();
 render(<InquiryDealResult deal={{id:9,version:2,stage:'NEGOTIATION',result_only:true}} csrfToken="" onClose={close} onChanged={changed} onRefresh={vi.fn()}/>);
 expect(screen.getByRole('dialog',{name:'ثبت نتیجه قرار'})).toBeTruthy();
 expect(screen.queryByLabelText('موعد ادامه جست‌وجو')).toBeNull();
 expect(screen.queryByLabelText('اقدام بعدی')).toBeNull();
 fireEvent.click(screen.getByRole('radio',{name:outcome,exact:true}));
 fireEvent.click(screen.getByRole('button',{name:'ثبت نتیجه'}));expect(fetcher).not.toHaveBeenCalled();
 expect(screen.getByRole('textbox',{name:'توضیحات نتیجه'}).getAttribute('aria-invalid')).toBe('true');
 fireEvent.change(screen.getByRole('textbox',{name:'توضیحات نتیجه'}),{target:{value:'توضیح آزمایشی'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت نتیجه'}));
 await waitFor(()=>expect(changed).toHaveBeenCalledTimes(1));
 const [url,init]=fetcher.mock.calls[0] as unknown as [string,RequestInit];
 expect(url).toBe(`/crm/api/deals/9/${outcome==='موفق'?'succeed':'close'}/`);
 const body=JSON.parse(String(init.body));expect(body.version).toBe(2);
 expect(body[outcome==='موفق'?'result_notes':'closure_reason']).toBe('توضیح آزمایشی');
 expect(body.followup_at).toBeUndefined();expect(body.next_action).toBeUndefined();expect(close).toHaveBeenCalledTimes(1);
});

it('allows reviewed recovery when only the setting changes, preserving the description',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({detail:'تنظیم ثبت نتیجه تغییر کرده است'}),{status:409})));
 function Page(){const [simple,setSimple]=useState(true);return <InquiryDealResult deal={{id:9,version:1,stage:'NEGOTIATION',result_only:simple}} csrfToken="" onClose={vi.fn()} onChanged={vi.fn()} onRefresh={async()=>{setSimple(false);}}/>;}
 render(<Page/>);
 fireEvent.click(screen.getByRole('radio',{name:'موفق',exact:true}));
 fireEvent.change(screen.getByRole('textbox',{name:'توضیحات نتیجه'}),{target:{value:'توضیح محفوظ'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت نتیجه'}));
 fireEvent.click(await screen.findByRole('button',{name:'دریافت وضعیت تازه و بازبینی'}));
 const review=await screen.findByRole('checkbox',{name:'وضعیت تازه را بازبینی کردم'});
 expect((screen.getByRole('textbox',{name:'دلیل عدم توافق'}) as HTMLTextAreaElement).value).toBe('توضیح محفوظ');
 fireEvent.click(review);
 expect((screen.getByRole('button',{name:'ثبت نتیجه'}) as HTMLButtonElement).disabled).toBe(false);
});


it.each(['CONTINUE_SEARCH','REQUEST_CLOSE'])('requires and submits a next action for a failed simple result: %s',async(nextAction)=>{
 const fetcher=vi.fn(async()=>new Response(JSON.stringify({id:9})));vi.stubGlobal('fetch',fetcher);
 const changed=vi.fn(async()=>{});
 render(<InquiryDealResult deal={{id:9,version:2,stage:'NEGOTIATION',result_only:true}} csrfToken="" onClose={vi.fn()} onChanged={changed} onRefresh={vi.fn()}/>);
 fireEvent.click(screen.getByRole('radio',{name:'ناموفق',exact:true}));
 fireEvent.change(screen.getByRole('textbox',{name:'توضیحات نتیجه'}),{target:{value:'توافق حاصل نشد'}});
 expect(screen.getByRole('combobox',{name:'اقدام بعدی'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'ثبت نتیجه'}));
 expect(fetcher).not.toHaveBeenCalled();expect(screen.getByRole('alert').textContent).toContain('موعد آینده');
 if(nextAction==='CONTINUE_SEARCH'){
  fireEvent.change(screen.getByLabelText('موعد ادامه جست‌وجو'),{target:{value:'2000-01-01T09:00:00Z'}});
  fireEvent.click(screen.getByRole('button',{name:'ثبت نتیجه'}));expect(fetcher).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('موعد ادامه جست‌وجو'),{target:{value:'2099-12-01T09:00:00+03:30'}});
 }else{
  const native=document.querySelector('select[aria-label="اقدام بعدی"]')!;
  fireEvent.change(native,{target:{value:'REQUEST_CLOSE'}});
  expect(screen.queryByLabelText('موعد ادامه جست‌وجو')).toBeNull();
 }
 fireEvent.click(screen.getByRole('button',{name:'ثبت نتیجه'}));
 await waitFor(()=>expect(changed).toHaveBeenCalledTimes(1));
 const [url,init]=fetcher.mock.calls[0] as unknown as [string,RequestInit];
 expect(url).toBe('/crm/api/deals/9/close/');
 expect(JSON.parse(String(init.body))).toEqual({version:2,result_only:true,closure_reason:'توافق حاصل نشد',next_action:nextAction,...(nextAction==='CONTINUE_SEARCH'?{followup_at:'2099-12-01T09:00:00+03:30'}:{})});
});
