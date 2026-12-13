// @vitest-environment jsdom
import React from 'react';
import {afterEach, expect, it, vi} from 'vitest';
import {render, cleanup, fireEvent, screen} from '@testing-library/react';
import {PropertyAppraiserPicker} from './components/PropertyAppraiserPicker';
afterEach(cleanup);
const people=[{id:1,full_name:'مدیر آزمایشی',role:'GENERAL_MANAGER'},{id:2,full_name:'همکار آزمایشی',role:'AGENT'}];
it('opens a dialog and selects myself by account id',async()=>{
 const change=vi.fn();render(<PropertyAppraiserPicker label="کارشناس مسئول" value="" onChange={change} consultants={people} currentUserId={1}/>);
 fireEvent.click(screen.getByRole('button',{name:/کارشناس مسئول/}));
 expect(await screen.findByRole('dialog',{name:'انتخاب کارشناس'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:/خودم/}));expect(change).toHaveBeenCalledWith('1');
});
it('hides creation without an authorized callback',()=>{
 render(<PropertyAppraiserPicker label="کارشناس مسئول" value="" onChange={vi.fn()} consultants={people}/>);
 fireEvent.click(screen.getByRole('button',{name:/کارشناس مسئول/}));expect(screen.queryByRole('button',{name:'افزودن کارشناس'})).toBeNull();
});
it('creates and selects the returned account',async()=>{
 const change=vi.fn();const create=vi.fn().mockResolvedValue({id:55,full_name:'همکار جدید',role:'AGENT'});
 render(<PropertyAppraiserPicker label="کارشناس مسئول" value="" onChange={change} consultants={people} onCreate={create}/>);
 fireEvent.click(screen.getByRole('button',{name:/کارشناس مسئول/}));fireEvent.click(screen.getByRole('button',{name:'افزودن کارشناس'}));
 for(const [name,value] of [['نام','همکار'],['نام خانوادگی','جدید'],['نام کاربری','new-agent'],['رمز عبور موقت','test-password-123']])fireEvent.change(screen.getByLabelText(new RegExp(`^${name}\\*?$`)),{target:{value}});
 fireEvent.click(screen.getByRole('button',{name:'ساخت و انتخاب کارشناس'}));await vi.waitFor(()=>expect(change).toHaveBeenCalledWith('55'));
});
it('preserves fields after a failed creation',async()=>{
 render(<PropertyAppraiserPicker label="کارشناس مسئول" value="" onChange={vi.fn()} consultants={[]} onCreate={vi.fn().mockRejectedValue(new Error('نام کاربری تکراری است'))}/>);
 fireEvent.click(screen.getByRole('button',{name:/کارشناس مسئول/}));fireEvent.click(screen.getByRole('button',{name:'افزودن کارشناس'}));
 for(const [name,value] of [['نام','همکار'],['نام خانوادگی','جدید'],['نام کاربری','duplicate'],['رمز عبور موقت','test-password-123']])fireEvent.change(screen.getByLabelText(new RegExp(`^${name}\\*?$`)),{target:{value}});
 fireEvent.click(screen.getByRole('button',{name:'ساخت و انتخاب کارشناس'}));expect(await screen.findByRole('alert')).toHaveProperty('textContent','نام کاربری تکراری است');
 expect((screen.getByLabelText(/^نام کاربری/) as HTMLInputElement).value).toBe('duplicate');
});
