// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {render, cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {ClosePropertyCaseAction} from './components/ClosePropertyCaseAction';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('closes before any appraisal with an explicit reason and version',async()=>{
 const changed=vi.fn(),fetcher=vi.fn(async()=>new Response('{}',{status:200}));vi.stubGlobal('fetch',fetcher);
 render(<ClosePropertyCaseAction record={{id:4,status:'ACTIVE',version:7,can_close:true} as any} csrfToken="" onChanged={changed}/>);
 fireEvent.click(screen.getByRole('button',{name:'بستن پرونده'}));
 fireEvent.click(screen.getByRole('button',{name:'بستن و غیرفعال‌کردن'}));expect(fetcher).not.toHaveBeenCalled();
 fireEvent.change(screen.getByLabelText('دلیل بستن پرونده'),{target:{value:'آزمایشی انصراف مالک'}});
 fireEvent.click(screen.getByRole('button',{name:'بستن و غیرفعال‌کردن'}));
 await waitFor(()=>expect(changed).toHaveBeenCalledOnce());
 expect(JSON.parse(fetcher.mock.calls[0][1].body as string)).toEqual({status:'CLOSED',reason:'آزمایشی انصراف مالک',version:7});
});
it.each([undefined,false])('hides close when capability is missing or denied (%s)',can_close=>{
 render(<ClosePropertyCaseAction record={{id:4,status:'ACTIVE',can_close} as any} csrfToken="" onChanged={vi.fn()}/>);
 expect(screen.queryByRole('button',{name:'بستن پرونده'})).toBeNull();
});
