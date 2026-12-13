// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {useState} from 'react';
import {Time24Input} from './Time24Input';
import {AccessibleModal} from './AccessibleModal';
afterEach(cleanup);
function Form({initial=''}:{initial?:string}){const [value,setValue]=useState(initial);return <><Time24Input label="زمان" value={value} onChange={setValue} required/><output>{value}</output></>;}
const open=()=>{fireEvent.click(screen.getByRole('button',{name:'انتخاب زمان'}));return screen.getByRole('dialog',{name:'انتخاب ساعت'});};
it('opens a modal, accepts Persian digits, and only saves on confirmation',()=>{
 render(<Form initial="12:37"/>);const dialog=open();
 const hour=within(dialog).getByRole('spinbutton',{name:'زمان — ساعت'});fireEvent.change(hour,{target:{value:'۲۳'}});
 expect(screen.getByRole('status').textContent).toBe('12:37');fireEvent.click(within(dialog).getByRole('button',{name:'تأیید ساعت'}));expect(screen.getByRole('status').textContent).toBe('23:37');expect(screen.queryByRole('dialog')).toBeNull();
});
it('supports arrows, zero padding and cancellation without modifying the saved time',()=>{
 render(<Form initial="23:59"/>);const dialog=open();const minute=within(dialog).getByRole('spinbutton',{name:'زمان — دقیقه'});
 fireEvent.click(screen.getByRole('button',{name:'افزایش ساعت زمان'}));fireEvent.keyDown(minute,{key:'ArrowUp'});
 expect((screen.getByRole('spinbutton',{name:'زمان — ساعت'}) as HTMLInputElement).value).toBe('00');expect((minute as HTMLInputElement).value).toBe('00');
 fireEvent.click(screen.getByRole('button',{name:'انصراف'}));expect(screen.getByRole('status').textContent).toBe('23:59');
 open();const hour=screen.getByRole('spinbutton',{name:'زمان — ساعت'});fireEvent.change(hour,{target:{value:'9'}});fireEvent.blur(hour);expect((hour as HTMLInputElement).value).toBe('09');
});
it('blocks invalid input and preserves the draft for correction',()=>{
 render(<Form initial="09:00"/>);open();const hour=screen.getByRole('spinbutton',{name:'زمان — ساعت'});fireEvent.change(hour,{target:{value:'29'}});
 expect((screen.getByRole('button',{name:'تأیید ساعت'}) as HTMLButtonElement).disabled).toBe(true);expect((hour as HTMLInputElement).value).toBe('29');
 fireEvent.change(hour,{target:{value:'14'}});fireEvent.click(screen.getByRole('button',{name:'تأیید ساعت'}));expect(screen.getByRole('status').textContent).toBe('14:00');
});
it('closes only the clock modal with Escape when opened inside another modal',()=>{
 const close=vi.fn();render(<AccessibleModal open title="فرم نمونه" onClose={close}><Form initial="00:00"/></AccessibleModal>);open();fireEvent.keyDown(document,{key:'Escape'});
 expect(screen.getByRole('dialog',{name:'فرم نمونه'})).toBeTruthy();expect(screen.queryByRole('dialog',{name:'انتخاب ساعت'})).toBeNull();expect(close).not.toHaveBeenCalled();
});
