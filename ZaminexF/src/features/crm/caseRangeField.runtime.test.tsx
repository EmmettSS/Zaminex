// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {render, cleanup,fireEvent,screen} from '@testing-library/react';
import {CaseRangeField} from './components/CaseRangeField';
afterEach(cleanup);
it('shows the only active range as a name instead of asking the user to choose',()=>{
 render(<CaseRangeField ranges={[{id:1,name:'رنج آزمایشی'}]} value="1" onChange={vi.fn()} allowWithoutRange={false}/>);
 expect(screen.getByText('رنج آزمایشی')).toBeTruthy();
 expect(screen.queryByRole('combobox')).toBeNull();
});
it('offers a choice when several ranges are available',()=>{
 const change=vi.fn();render(<CaseRangeField ranges={[{id:1,name:'رنج شمال'},{id:2,name:'رنج جنوب'}]} value="1" onChange={change} allowWithoutRange={false}/>);
 const select=screen.getByRole('combobox',{name:'رنج پرونده (الزامی)'});
 expect(select).toBeTruthy();
 // The common UnifiedSelect is verified through its user-facing keyboard interaction.
 fireEvent.keyDown(select,{key:'Enter'});
 fireEvent.click(screen.getByRole('option',{name:'رنج جنوب'}));
 expect(change).toHaveBeenCalledWith('2');
});
it.each([true,false])('keeps the no-range state visible and explains the actual permission (%s)',allowWithoutRange=>{
 render(<CaseRangeField ranges={[]} value="" onChange={vi.fn()} allowWithoutRange={allowWithoutRange}/>);
 expect(screen.getByText('رنج فعالی برای انتخاب موجود نیست.')).toBeTruthy();
 expect(screen.getByText(allowWithoutRange?'مدیر مجاز می‌تواند بدون رنج، مسئول پرونده را از فهرست مجاز انتخاب کند.':'برای ثبت پرونده، مدیر باید حساب شما را به یک رنج فعال اضافه کند.')).toBeTruthy();
 expect(screen.queryByRole('combobox')).toBeNull();
});

it('keeps no-range selectable even with exactly one range',()=>{
 const change=vi.fn();
 render(<CaseRangeField optional ranges={[{id:1,name:'فروش'}]} value="1" onChange={change} allowWithoutRange/>);
 fireEvent.keyDown(screen.getByRole('combobox',{name:'رنج پرونده (اختیاری)'}),{key:'Enter'});
 expect(screen.getByRole('option',{name:'فروش'})).toBeTruthy();
 fireEvent.click(screen.getByRole('option',{name:'بدون رنج — فقط کارشناسی'}));
 expect(change).toHaveBeenCalledWith('');
});
it('offers appraisal-only mode when no range exists',()=>{
 render(<CaseRangeField optional ranges={[]} value="" onChange={vi.fn()} allowWithoutRange/>);
 expect(screen.getByRole('combobox',{name:'رنج پرونده (اختیاری)'})).toBeTruthy();
 expect(screen.getByText('کارشناس فقط کارشناسی را انجام می‌دهد؛ تعیین رنج و ایجاد عرضه با مدیر مجاز است.')).toBeTruthy();
});
