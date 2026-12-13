// @vitest-environment jsdom
import {afterEach,it,expect,vi} from 'vitest';
import {render, cleanup,screen,fireEvent,waitFor} from '@testing-library/react';
import {PersonalCaseNameButton} from './components/PersonalCaseNameButton';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('saves a private label through the server and retains the official code in the dialog',async()=>{
 const fetch=vi.fn(async()=>new Response(JSON.stringify({personal_name:'خانه باغ'})));vi.stubGlobal('fetch',fetch);const changed=vi.fn(async()=>{});
 render(<PersonalCaseNameButton kind="property-cases" id={9} name="" code="R-9" csrfToken="" onChanged={changed}/>);
 fireEvent.click(screen.getByRole('button',{name:'درج نام نمایشی'}));expect(screen.getByText(/R-9/)).toBeTruthy();
 fireEvent.change(screen.getByRole('textbox',{name:'نام نمایشی'}),{target:{value:'خانه باغ'}});fireEvent.click(screen.getByRole('button',{name:'ذخیره نام'}));
 await waitFor(()=>expect(changed).toHaveBeenCalledOnce());expect(fetch.mock.calls[0][0]).toBe('/crm/api/property-cases/9/personal-name/');
});

it('uses a shared contract display name rather than a private case name',async()=>{
 const fetch=vi.fn(async()=>new Response(JSON.stringify({display_name:'قرارداد برج'})));vi.stubGlobal('fetch',fetch);
 render(<PersonalCaseNameButton kind="contracts" id={5} name="" code="C-5" csrfToken="" onChanged={async()=>{}}/>);
 fireEvent.click(screen.getByRole('button',{name:'درج نام نمایشی'}));expect(screen.getByRole('dialog',{name:'نام نمایشی قرارداد'})).toBeTruthy();
 expect(screen.getByText(/برای همه کاربران دارای دسترسی/)).toBeTruthy();expect(screen.queryByText(/فقط برای شماست/)).toBeNull();
 fireEvent.change(screen.getByLabelText('نام نمایشی'),{target:{value:'قرارداد برج'}});fireEvent.click(screen.getByRole('button',{name:'ذخیره نام'}));
 await waitFor(()=>expect(fetch.mock.calls[0][0]).toBe('/crm/api/contracts/5/display-name/'));
});
