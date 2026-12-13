// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {act,render,cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {RangeRoutesButton} from './components/RangeRoutesPanel';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const route={route_id:1,group:55,version:3,responsibility_version:9,preference:31,district:10,district_name:'معلم',deal_type:1,deal_type_name:'خرید',selected_range:20,assigned_to:11,ranges:[{id:20,name:'رنج معلم',mode:'manager',agents:[{id:10,name:'اول'},{id:11,name:'کارشناس دوم'}]},{id:21,name:'رنج مقصد',mode:'manager',agents:[{id:12,name:'مقصد'}]}]};
function setup(item=route,readOnly=false,fail=false){const posts:unknown[]=[];const changed=vi.fn();const fetcher=vi.fn(async(_input,init)=>{if(init?.method==='POST'){posts.push(JSON.parse(init.body));return new Response(JSON.stringify(fail?{detail:'تعارض نسخه'}:{}),{status:fail?409:200});}return new Response(JSON.stringify({routes:[item]}));});vi.stubGlobal('fetch',fetcher);render(<RangeRoutesButton csrfToken="" inquiryId={8} readOnly={readOnly} onChanged={changed}/>);return {posts,changed,fetcher};}
it('opens the shared two-step form lazily with the saved consultant and closes without mutation',async()=>{
 const {fetcher,posts}=setup();expect(fetcher).not.toHaveBeenCalled();fireEvent.click(screen.getByRole('button',{name:'مدیریت ارجاع‌ها'}));
 await screen.findByRole('dialog',{name:'مدیریت مسئولیت نیازها'});await screen.findByText('نیاز ۱ · خرید · معلم');
 expect((document.querySelector('select') as HTMLSelectElement).value).toBe('11');
 expect(screen.getByRole('list',{name:'مراحل تعیین مسئولیت'})).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:'ادامه در زمانی دیگر'}));expect(posts).toHaveLength(0);
});
it('revisits ranges and sends destination consultant with route and responsibility versions',async()=>{
 const {posts,changed}=setup();fireEvent.click(screen.getByRole('button',{name:'مدیریت ارجاع‌ها'}));await screen.findByText('نیاز ۱ · خرید · معلم');
 fireEvent.click(screen.getByRole('button',{name:'بازبینی انتخاب رنج'}));fireEvent.change(document.querySelector('select')!,{target:{value:'21'}});fireEvent.click(screen.getByRole('button',{name:'ادامه به ارجاع نیازها'}));
 expect(screen.getByText('کارشناس: مقصد')).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:'ثبت ارجاع‌ها'}));
 await waitFor(()=>expect(changed).toHaveBeenCalledOnce());expect(posts).toEqual([{mode:'manage',decisions:[{route_id:1,version:3,responsibility_version:9,sales_range:21,assigned_to:12}]}]);
});
it.each([true,false])('keeps read only or missing server authority non-actionable: %s',async readOnly=>{
 const {posts}=setup({...route,ranges:[{...route.ranges[0],mode:'waiting'}]},readOnly);fireEvent.click(screen.getByRole('button',{name:'مدیریت ارجاع‌ها'}));await screen.findByText('کارشناس مسئول: کارشناس دوم');
 expect(document.querySelector('select')).toBeNull();fireEvent.click(screen.getByRole('button',{name:'ثبت ارجاع‌ها'}));expect(posts).toHaveLength(0);
});
it('preserves choice after conflict and offers refresh',async()=>{
 const {changed}=setup(route,false,true);fireEvent.click(screen.getByRole('button',{name:'مدیریت ارجاع‌ها'}));await screen.findByText('نیاز ۱ · خرید · معلم');fireEvent.change(document.querySelector('select')!,{target:{value:'10'}});fireEvent.click(screen.getByRole('button',{name:'ثبت ارجاع‌ها'}));await screen.findByText('تعارض نسخه');expect(changed).not.toHaveBeenCalled();expect((document.querySelector('select') as HTMLSelectElement).value).toBe('10');expect(screen.getByRole('button',{name:'دریافت آخرین وضعیت'})).toBeTruthy();
});
it('bounds a stalled route read and offers a retry without leaving the dialog locked',async()=>{
 vi.useFakeTimers();let signal:AbortSignal;
 vi.stubGlobal('fetch',vi.fn((_url,init)=>{signal=init.signal;return new Promise<Response>(()=>{});}));
 const view=render(<RangeRoutesButton csrfToken="" inquiryId={8}/>);
 try{
  fireEvent.click(screen.getByRole('button',{name:'مدیریت ارجاع‌ها'}));
  await act(async()=>{await vi.advanceTimersByTimeAsync(45001);});
  expect(screen.getByText('دریافت وضعیت ارجاع بیش از حد طول کشید؛ دوباره تلاش کنید.')).toBeTruthy();
  expect((screen.getByRole('button',{name:'دریافت آخرین وضعیت'}) as HTMLButtonElement).disabled).toBe(false);
  expect(signal!.aborted).toBe(true);
 }finally{view.unmount();vi.useRealTimers();}
});
it('cancels the shared route read when the entrypoint unmounts',async()=>{
 let signal:AbortSignal;
 vi.stubGlobal('fetch',vi.fn((_url,init)=>{signal=init.signal;return new Promise<Response>(()=>{});}));
 const view=render(<RangeRoutesButton csrfToken="" inquiryId={8}/>);
 fireEvent.click(screen.getByRole('button',{name:'مدیریت ارجاع‌ها'}));
 view.unmount();expect(signal!.aborted).toBe(true);
});
it('lets the user cancel a slow shared route read without writing',async()=>{
 let signal:AbortSignal;
 const fetcher=vi.fn((_url,init)=>{signal=init.signal;return new Promise<Response>(()=>{});});
 vi.stubGlobal('fetch',fetcher);render(<RangeRoutesButton csrfToken="" inquiryId={8}/>);
 fireEvent.click(screen.getByRole('button',{name:'مدیریت ارجاع‌ها'}));
 fireEvent.click(screen.getByRole('button',{name:'ادامه در زمانی دیگر'}));
 expect(signal!.aborted).toBe(true);expect(screen.queryByRole('dialog')).toBeNull();
 expect(fetcher.mock.calls.every(([,init])=>init?.method!=='POST')).toBe(true);
});

it('keeps the original second need number for a scoped consultant',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({routes:[route]}))));
 render(<RangeRoutesButton csrfToken="" inquiryId={8} preferences={[{id:route.preference,deal_type:route.deal_type,need_number:2}]}/>);
 fireEvent.click(screen.getByRole('button',{name:'مدیریت ارجاع‌ها'}));
 expect(await screen.findByText('نیاز ۲ · خرید · معلم')).toBeTruthy();
});
