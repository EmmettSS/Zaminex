// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {useState} from 'react';
import {JalaliDateTimeInput} from './JalaliDateTimeInput';
vi.mock('./JalaliDateInput',()=>({JalaliDateInput:({value,onChange}:any)=><input aria-label="روز" value={value} onChange={e=>onChange(e.target.value)}/>}));
afterEach(cleanup);
function Form({initial=''}:{initial?:string}){const [value,setValue]=useState(initial);return <><JalaliDateTimeInput name="time" label="موعد" value={value} onChange={setValue}/><output data-testid="value">{value}</output></>;}
it('keeps the chosen date when editing the clock through a temporarily empty input',()=>{
 render(<Form initial="2026-11-04T05:30:00.000Z"/>);fireEvent.click(screen.getByRole("button",{name:"انتخاب ساعت"}));
 fireEvent.change(screen.getByLabelText('ساعت — ساعت'),{target:{value:''}});
 fireEvent.change(screen.getByLabelText('ساعت — ساعت'),{target:{value:'14'}});fireEvent.change(screen.getByLabelText('ساعت — دقیقه'),{target:{value:'25'}});
 fireEvent.click(screen.getByRole('button',{name:'تأیید ساعت'}));expect(screen.getByTestId('value').textContent).toBe('2026-11-04T10:55:00.000Z');
 expect((screen.getByLabelText('روز') as HTMLInputElement).value).toBe('2026-11-04');
});
it('preserves clock-first selection then combines it with the chosen day',()=>{
 render(<Form/>);fireEvent.click(screen.getByRole("button",{name:"انتخاب ساعت"}));fireEvent.change(screen.getByLabelText('ساعت — ساعت'),{target:{value:'16'}});fireEvent.change(screen.getByLabelText('ساعت — دقیقه'),{target:{value:'45'}});fireEvent.click(screen.getByRole('button',{name:'تأیید ساعت'}));fireEvent.change(screen.getByLabelText('روز'),{target:{value:'2026-11-05'}});
 expect(screen.getByTestId('value').textContent).toBe('2026-11-05T13:15:00.000Z');
});

it('keeps explicit midnight and synchronizes external record changes',()=>{
 const mounted=render(<JalaliDateTimeInput name="time" label="موعد" value="2026-11-03T20:30:00Z" onChange={vi.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:'انتخاب ساعت'}));expect((screen.getByLabelText('ساعت — ساعت') as HTMLInputElement).value).toBe('00');fireEvent.click(screen.getByRole('button',{name:'انصراف'}));
 mounted.rerender(<JalaliDateTimeInput name="time" label="موعد" value="2026-11-05T11:15:00Z" onChange={vi.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:'انتخاب ساعت'}));expect((screen.getByLabelText('ساعت — ساعت') as HTMLInputElement).value).toBe('14');
 expect(screen.getByText(/زمان انتخاب‌شده/).textContent).toContain('14:45');
});
