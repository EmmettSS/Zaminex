// @vitest-environment jsdom
import {useState} from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,render,screen,fireEvent,within,waitFor} from '@testing-library/react';
import {JalaliDateInput} from './JalaliDateInput';
import {jalaliToGregorianISO} from '../../lib/jdate';
afterEach(cleanup);
it('chooses year and month from lists without committing a date until a day is selected',async()=>{
 const change=vi.fn();
 render(<JalaliDateInput value={jalaliToGregorianISO('1405-08-17')} onChange={change}/>);
 fireEvent.click(screen.getByRole('button',{name:/۱۷.*آبان|۱۴۰۵/}));
 const calendar=await screen.findByRole('dialog',{name:'تقویم شمسی'});
 fireEvent.click(within(calendar).getByRole('button',{name:'انتخاب ماه'}));
 const months=screen.getByRole('listbox',{name:'ماه‌های سال'});
 expect(within(months).getAllByRole('option')).toHaveLength(12);
 expect(calendar.querySelector('select')).toBeNull();
 fireEvent.click(within(months).getByRole('option',{name:'تیر'}));
 expect(change).not.toHaveBeenCalled();
 fireEvent.click(within(calendar).getByRole('button',{name:'انتخاب سال'}));
 fireEvent.click(screen.getByRole('option',{name:'۱۴۰۰'}));
 expect(change).not.toHaveBeenCalled();
 fireEvent.click(within(calendar).getByRole('button',{name:'۱',exact:true}));
 expect(change).toHaveBeenCalledWith(jalaliToGregorianISO('1400-04-01'));
});
it('supports year paging and keyboard navigation and returns from the list on Escape',async()=>{
 function Form(){const [value,setValue]=useState(jalaliToGregorianISO('1405-08-17'));return <JalaliDateInput value={value} onChange={setValue}/>;}
 render(<Form/>);fireEvent.click(screen.getByRole('button',{name:/۱۴۰۵/}));
 const calendar=await screen.findByRole('dialog',{name:'تقویم شمسی'});
 fireEvent.click(within(calendar).getByRole('button',{name:'انتخاب سال'}));
 const initial=screen.getAllByRole('option').map(node=>node.textContent);
 fireEvent.click(screen.getByRole('button',{name:'سال‌های قبل'}));
 expect(screen.getAllByRole('option').map(node=>node.textContent)).not.toEqual(initial);
 fireEvent.click(screen.getByRole('button',{name:'سال‌های بعد'}));
 const list=screen.getByRole('listbox',{name:'سال‌های تقویم'});
 const options=within(list).getAllByRole('option');
 fireEvent.keyDown(list,{key:'Home'});expect(document.activeElement).toBe(options[0]);
 fireEvent.keyDown(list,{key:'ArrowDown'});expect(document.activeElement).toBe(options[1]);
 fireEvent.keyDown(list,{key:'Escape'});
 await waitFor(()=>expect(screen.queryByRole('listbox')).toBeNull());
 expect(screen.getByRole('dialog',{name:'تقویم شمسی'})).toBeTruthy();
});
