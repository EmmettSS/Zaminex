import type {ReactElement} from 'react';
import {PermissionProvider} from '../../shared/lib/permissions';
// @vitest-environment jsdom
import {afterEach,expect,it,vi} from "vitest";
import {act,render as rtlRender, cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {ContractContactPicker} from "./components/ContractContactPicker";
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.useRealTimers();});
function render(ui:ReactElement,permissions:string[]|null=['contact.view']){return rtlRender(<PermissionProvider permissions={permissions}>{ui}</PermissionProvider>);}
it("searches contacts and selects without writing a record",async()=>{
 const fetcher=vi.fn(async()=>new Response(JSON.stringify({results:[{id:7,full_name:"شخص انتخابی",national_code:"123",phones:[{phone:"09123456789"}]}],next:null})));
 vi.stubGlobal("fetch",fetcher);const onSelect=vi.fn();
 render(<ContractContactPicker open csrfToken="" onClose={vi.fn()} onSelect={onSelect}/>);
 await screen.findByText("شخص انتخابی");
 fireEvent.change(screen.getByLabelText("جست‌وجوی اشخاص"),{target:{value:"123"}});
 await waitFor(()=>expect(fetcher.mock.calls.some(call=>String(call[0]).includes("search=123"))).toBe(true));
 fireEvent.click(await screen.findByRole("button",{name:/شخص انتخابی/}));
 expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({id:7}));
 expect(fetcher.mock.calls.every(call=>!call[1]?.method||call[1].method==="GET")).toBe(true);
});
it("shows an empty search and permits cancellation",async()=>{
 vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify({results:[],next:null}))));
 const onClose=vi.fn();render(<ContractContactPicker open csrfToken="" onClose={onClose} onSelect={vi.fn()}/>);
 await screen.findByText(/شخصی پیدا نشد/);
 fireEvent.click(screen.getByRole("button",{name:"انصراف"}));expect(onClose).toHaveBeenCalledOnce();
});

it.each([[],null])('does not request or display the directory without effective contact.view: %o',async permissions=>{
 vi.useFakeTimers();const fetcher=vi.fn(async()=>new Response(JSON.stringify({results:[],next:null}))),onSelect=vi.fn();vi.stubGlobal('fetch',fetcher);
 render(<ContractContactPicker open csrfToken="" onClose={vi.fn()} onSelect={onSelect}/>,permissions);
 await act(async()=>{vi.advanceTimersByTime(300);});
 expect(fetcher).not.toHaveBeenCalled();expect(screen.queryByRole('dialog')).toBeNull();expect(onSelect).not.toHaveBeenCalled();
});
it('clears loaded identities on revocation and refetches instead of displaying cached people after restore',async()=>{
 let finish!:(response:Response)=>void;
 const fetcher=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({results:[{id:7,full_name:'شخص قدیمی آزمایشی',phones:[]}],next:null}))).mockImplementation(()=>new Promise<Response>(resolve=>{finish=resolve;}));
 vi.stubGlobal('fetch',fetcher);const onSelect=vi.fn();
 const tree=(permissions:string[])=> <PermissionProvider permissions={permissions}><ContractContactPicker open csrfToken="" onClose={vi.fn()} onSelect={onSelect}/></PermissionProvider>;
 const view=rtlRender(tree(['contact.view']));await screen.findByText('شخص قدیمی آزمایشی');
 view.rerender(tree([]));expect(screen.queryByRole('dialog')).toBeNull();expect(screen.queryByText('شخص قدیمی آزمایشی')).toBeNull();
 view.rerender(tree(['contact.view']));expect(screen.queryByText('شخص قدیمی آزمایشی')).toBeNull();
 await waitFor(()=>expect(fetcher).toHaveBeenCalledTimes(2));
 await act(async()=>{finish(new Response(JSON.stringify({results:[{id:8,full_name:'شخص تازه آزمایشی',phones:[]}],next:null})));});
 fireEvent.click(await screen.findByRole('button',{name:/شخص تازه آزمایشی/}));
 expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({id:8}));
});
it('aborts and ignores an in-flight directory response when contact.view is revoked',async()=>{
 let finish!:(response:Response)=>void;let signal:AbortSignal|undefined;
 const fetcher=vi.fn(async(_input:unknown,init?:RequestInit)=>{signal=init?.signal||undefined;return new Promise<Response>(resolve=>{finish=resolve;});});vi.stubGlobal('fetch',fetcher);const onSelect=vi.fn();
 const tree=(permissions:string[])=> <PermissionProvider permissions={permissions}><ContractContactPicker open csrfToken="" onClose={vi.fn()} onSelect={onSelect}/></PermissionProvider>;
 const view=rtlRender(tree(['contact.view']));await waitFor(()=>expect(fetcher).toHaveBeenCalledOnce());
 view.rerender(tree([]));expect(signal?.aborted).toBe(true);
 await act(async()=>{finish(new Response(JSON.stringify({results:[{id:7,full_name:'شخص پاسخ قدیمی آزمایشی',phones:[]}],next:null})));});
 expect(screen.queryByRole('dialog')).toBeNull();expect(screen.queryByText('شخص پاسخ قدیمی آزمایشی')).toBeNull();expect(onSelect).not.toHaveBeenCalled();
});
