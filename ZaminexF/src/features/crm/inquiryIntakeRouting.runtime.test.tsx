// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {render, cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {useState} from 'react';
import {useInquiryIntakeRouting} from './components/InquiryIntakeRouting';
const preferences=[{deal_type:1,districts:[10]}];
function Harness(){
 const routing=useInquiryIntakeRouting('',new Map([[1,'خرید']]),new Map([[10,'معلم']]));
 const [result,setResult]=useState('');
 return <><button onClick={()=>void routing.choose(preferences).then(value=>setResult(JSON.stringify(value) || 'لغو شد')).catch(error=>setResult(error.message))}>ثبت</button><output data-testid="result">{result}</output>{routing.dialog}</>;
}
function setup(ranges:unknown[],status=200){const fetcher=vi.fn(async()=>new Response(JSON.stringify({routes:[{deal_type:1,district:10,ranges}]}),{status}));vi.stubGlobal('fetch',fetcher);render(<Harness/>);fireEvent.click(screen.getByRole('button',{name:'ثبت'}));return fetcher;}
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('uses the unique self destination without a modal or another person selector',async()=>{
 setup([{id:2,name:'رنج معلم',mode:'self',agents:[]}]);
 await waitFor(()=>expect(screen.getByTestId('result').textContent).toContain('"sales_range":2'));
 expect(screen.queryByRole('dialog')).toBeNull();
 expect(JSON.parse(screen.getByTestId('result').textContent!)).toEqual([{deal_type:1,district:10,sales_range:2}]);
});
it('requires an eligible consultant for a range manager and submits that decision',async()=>{
 setup([{id:2,name:'رنج معلم',mode:'manager',agents:[{id:7,name:'کارشناس آزمایشی'},{id:8,name:'کارشناس دوم'}]}]);
 await screen.findByRole('dialog');
 expect(screen.getByText('رنج: رنج معلم')).toBeTruthy();
 const submit=screen.getByRole('button',{name:'ادامه ثبت درخواست'}) as HTMLButtonElement;
 expect(submit.disabled).toBe(true);
 fireEvent.change(document.querySelector('select[aria-label="کارشناس خرید · معلم"]')!,{target:{value:'7'}});
 expect(submit.disabled).toBe(false);fireEvent.click(submit);
 await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
 expect(JSON.parse(screen.getByTestId('result').textContent!)).toEqual([{deal_type:1,district:10,sales_range:2,assigned_to:7}]);
});
it('makes direct company assignment optional and discards the consultant when the range changes',async()=>{
 setup([{id:2,name:'رنج اول',mode:'company',agents:[{id:7,name:'کارشناس اول'}]},{id:3,name:'رنج دوم',mode:'company',agents:[{id:8,name:'کارشناس دوم'}]}]);
 await screen.findByRole('dialog');
 const range=document.querySelector('select[aria-label="رنج خرید · معلم"]')!;
 fireEvent.change(range,{target:{value:'2'}});
 const submit=screen.getByRole('button',{name:'ادامه ثبت درخواست'}) as HTMLButtonElement;
 expect(submit.disabled).toBe(false);
 fireEvent.click(screen.getByRole('checkbox',{name:'تعیین مستقیم کارشناس'}));
 expect(submit.disabled).toBe(false);
 expect(screen.getByText('کارشناس: کارشناس اول')).toBeTruthy();
 fireEvent.change(range,{target:{value:'3'}});
 expect(screen.queryByLabelText('کارشناس خرید · معلم')).toBeNull();
 fireEvent.click(submit);
 await waitFor(()=>expect(screen.getByTestId('result').textContent).toContain('"sales_range":3'));
 expect(screen.getByTestId('result').textContent).not.toContain('assigned_to');
});
it('allows a valid destination without an eligible consultant to remain pending and cancels safely',async()=>{
 const fetcher=setup([{id:2,name:'رنج معلم',mode:'manager',agents:[]}]);
 await screen.findByRole('dialog');
 expect((screen.getByRole('button',{name:'ادامه ثبت درخواست'}) as HTMLButtonElement).disabled).toBe(false);
 fireEvent.click(screen.getByRole('button',{name:'انصراف'}));
 await waitFor(()=>expect(screen.getByTestId('result').textContent).toBe('لغو شد'));
 expect(fetcher).toHaveBeenCalledTimes(1);
});
it('fails closed when the options response is not a route snapshot',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({detail:'نامعتبر'}))));render(<Harness/>);
 fireEvent.click(screen.getByRole('button',{name:'ثبت'}));
 await waitFor(()=>expect(screen.getByTestId('result').textContent).toContain('مقصدهای ارجاع دریافت نشد'));
 expect(screen.queryByRole('dialog')).toBeNull();
});
