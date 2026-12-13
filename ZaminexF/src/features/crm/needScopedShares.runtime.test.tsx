// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {renderWithToast as render} from '../../shared/testing/renderWithToast';
import {PermissionProvider} from '../../shared/lib/permissions';
import {IntroductionNeedGroups} from './components/IntroductionDealGroups';
const preferences=[{id:11,need_number:2,deal_type_name:'فروش'},{id:12,need_number:4,deal_type_name:'فروش'}];
const rows=[{id:1,preference:11},{id:2,preference_id_snapshot:12}];
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('keeps same-type need cards, comparison inputs and every share operation in the selected need',async()=>{
 const fetcher=vi.fn(async(_input,options)=>new Response(JSON.stringify(options?.method==='DELETE'?{}:{url:options?.method==='POST'?'/share/new':null})));
 vi.stubGlobal('fetch',fetcher);
 render(<PermissionProvider permissions={['inquiry.share']}><IntroductionNeedGroups inquiryId={7} preferences={preferences} rows={rows} csrfToken="">{({rows:scoped,filteredRows,filter})=><><div data-testid="comparison">{scoped.map(x=>x.id).join(',')}</div>{filter}{filteredRows.map(x=><p key={x.id}>معرفی {x.id}</p>)}</>}</IntroductionNeedGroups></PermissionProvider>);
 expect(screen.getByText('معرفی 1')).toBeTruthy();
 fireEvent.click(screen.getByRole('tab',{name:/نیاز ۴/}));
 expect(screen.queryByText('معرفی 1')).toBeNull();
 expect(screen.getByText('معرفی 2')).toBeTruthy();
 expect(screen.getByTestId('comparison').textContent).toBe('2');
 await waitFor(()=>expect(fetcher.mock.calls.some(([url])=>String(url).endsWith('?preference=12'))).toBe(true));
 fireEvent.click(screen.getByRole('button',{name:'ساخت لینک اختصاصی'}));
 await screen.findByRole('button',{name:'غیرفعال‌کردن لینک'});
 fireEvent.click(screen.getByRole('button',{name:'غیرفعال‌کردن لینک'}));
 await waitFor(()=>expect(fetcher.mock.calls.some(([url,options])=>String(url).endsWith('?preference=12')&&options?.method==='DELETE')).toBe(true));
 expect(fetcher.mock.calls.filter(([,options])=>options?.method==='POST').every(([url])=>String(url).endsWith('?preference=12'))).toBe(true);
});
it('discards an old need share response after switching tabs',async()=>{
 let resolveOld:(response:Response)=>void=()=>undefined;
 vi.stubGlobal('fetch',vi.fn(input=>String(input).endsWith('=11')?new Promise<Response>(resolve=>{resolveOld=resolve;}):Promise.resolve(new Response(JSON.stringify({url:'/share/second'})))));
 render(<PermissionProvider permissions={['inquiry.share']}><IntroductionNeedGroups inquiryId={7} preferences={preferences} rows={rows} csrfToken="">{()=>null}</IntroductionNeedGroups></PermissionProvider>);
 fireEvent.click(screen.getByRole('tab',{name:/نیاز ۴/}));
 await screen.findByDisplayValue('http://localhost:3000/share/second');
 await act(async()=>{resolveOld(new Response(JSON.stringify({url:'/share/first'})));});
 await waitFor(()=>expect(screen.queryByDisplayValue(/share\/first/)).toBeNull());
 expect(screen.getByDisplayValue('http://localhost:3000/share/second')).toBeTruthy();
});

it('does not replace the active need link when a previous need POST finishes late',async()=>{
 let finishPost:(response:Response)=>void=()=>undefined;
 vi.stubGlobal('fetch',vi.fn((input,options)=>options?.method==='POST'?new Promise<Response>(resolve=>{finishPost=resolve;}):Promise.resolve(new Response(JSON.stringify({url:String(input).endsWith('=12')?'/share/second':null})))));
 render(<PermissionProvider permissions={['inquiry.share']}><IntroductionNeedGroups inquiryId={7} preferences={preferences} rows={rows} csrfToken="">{()=>null}</IntroductionNeedGroups></PermissionProvider>);
 fireEvent.click(await screen.findByRole('button',{name:'ساخت لینک اختصاصی'}));
 fireEvent.click(screen.getByRole('tab',{name:/نیاز ۴/}));
 await screen.findByDisplayValue('http://localhost:3000/share/second');
 await act(async()=>{finishPost(new Response(JSON.stringify({url:'/share/first'})));});
 await waitFor(()=>expect(screen.queryByDisplayValue(/share\/first/)).toBeNull());
 expect(screen.getByDisplayValue('http://localhost:3000/share/second')).toBeTruthy();
});
it.each([false,true])('does not let a delayed initial GET undo a successful mutation (delete=%s)',async remove=>{
 let finishRead:(response:Response)=>void=()=>undefined;
 vi.stubGlobal('fetch',vi.fn((_input,options)=>!options?.method?new Promise<Response>(resolve=>{finishRead=resolve;}):Promise.resolve(new Response(JSON.stringify(options.method==='POST'?{url:'/share/fresh'}:{})))));
 render(<PermissionProvider permissions={['inquiry.share']}><IntroductionNeedGroups inquiryId={7} preferences={preferences} rows={rows} csrfToken="">{()=>null}</IntroductionNeedGroups></PermissionProvider>);
 fireEvent.click(screen.getByRole('button',{name:'ساخت لینک اختصاصی'}));
 await screen.findByDisplayValue('http://localhost:3000/share/fresh');
 if(remove){
  fireEvent.click(screen.getByRole('button',{name:'غیرفعال‌کردن لینک'}));
  await waitFor(()=>expect(screen.queryByRole('textbox')).toBeNull());
 }
 await act(async()=>{finishRead(new Response(JSON.stringify({url:'/share/obsolete'})));});
 expect(screen.queryByDisplayValue('http://localhost:3000/share/obsolete')).toBeNull();
 if(remove) expect(screen.queryByRole('textbox')).toBeNull();
 else expect(screen.getByDisplayValue('http://localhost:3000/share/fresh')).toBeTruthy();
});
