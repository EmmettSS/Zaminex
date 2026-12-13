// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {LoginPage} from './LoginPage';
vi.mock('../../shared/components/ThemeModeSwitch',()=>({ThemeModeSwitch:()=>null}));
vi.mock('../../shared/components/PasswordResetModal',()=>({PasswordResetModal:()=>null}));
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();});
it('uses a submit form for password fields and submits the existing server form once',()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:false}));
 const submit=vi.spyOn(HTMLFormElement.prototype,'submit').mockImplementation(()=>{});
 render(<LoginPage initialData={{loginUrl:'/accounts/login/',csrfToken:'test'}} navigate={vi.fn()}/>);
 const user=screen.getByLabelText('نام کاربری، موبایل یا ایمیل') as HTMLInputElement;
 const password=screen.getByLabelText('رمز عبور') as HTMLInputElement;
 fireEvent.change(user,{target:{value:'test-user'}});fireEvent.change(password,{target:{value:'test-password'}});
 expect(user.form).toBeTruthy();expect(password.form).toBe(user.form);
 expect(screen.getByRole('button',{name:/ورود به داشبورد/}).getAttribute('type')).toBe('submit');
 fireEvent.submit(user.form!);expect(submit).toHaveBeenCalledTimes(1);
 fireEvent.submit(user.form!);expect(submit).toHaveBeenCalledTimes(1);
});
it('uses a submit form for requesting an SMS code',()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:false}));
 render(<LoginPage initialData={{loginMethod:'sms'}} navigate={vi.fn()}/>);
 const mobile=screen.getByLabelText('شماره موبایل') as HTMLInputElement;
 expect(mobile.form).toBeTruthy();
 expect(screen.getByRole('button',{name:'دریافت کد تأیید'}).getAttribute('type')).toBe('submit');
});
