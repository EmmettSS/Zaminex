// @vitest-environment jsdom
import { AcceptPropertyLeadDialog } from '../../../features/crm/components/AcceptPropertyLeadDialog';
import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { JalaliDateInput } from './JalaliDateInput';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
function Form(){
 const [value,setValue]=useState('');const [open,setOpen]=useState(true);
 return <Dialog.Root open={open} onOpenChange={setOpen}><Dialog.Portal><Dialog.Overlay/><Dialog.Content><Dialog.Title>پذیرش و ارجاع</Dialog.Title><Dialog.Description>تعیین مهلت</Dialog.Description><JalaliDateInput value={value} onChange={setValue}/><output data-testid="value">{value}</output></Dialog.Content></Dialog.Portal></Dialog.Root>;
}
it('keeps the calendar interactive and focusable inside a modal and selects a date without dismissing the parent',async()=>{
 render(<Form/>);fireEvent.click(screen.getByRole('button',{name:'انتخاب تاریخ'}));
 const calendar=await screen.findByRole('dialog',{name:'تقویم شمسی'});
 expect(getComputedStyle(calendar).pointerEvents).toBe('auto');
 const next=within(calendar).getByRole('button',{name:'ماه بعد'});next.focus();expect(document.activeElement).toBe(next);
 fireEvent.click(next);fireEvent.click(within(calendar).getByRole('button',{name:'ماه قبل'}));
 fireEvent.click(within(calendar).getByRole('button',{name:'امروز'}));
 await waitFor(()=>expect(screen.queryByRole('dialog',{name:'تقویم شمسی'})).toBeNull());
 expect(screen.getByTestId('value').textContent).toMatch(/^\d{4}-\d{2}-\d{2}$/);
 expect(screen.getByRole('dialog',{name:'پذیرش و ارجاع'})).toBeTruthy();
});
it('closes only the calendar with the first Escape and returns focus to its trigger',async()=>{
 render(<Form/>);const trigger=screen.getByRole('button',{name:'انتخاب تاریخ'});fireEvent.click(trigger);
 const calendar=await screen.findByRole('dialog',{name:'تقویم شمسی'});
 fireEvent.keyDown(calendar,{key:'Escape'});
 await waitFor(()=>expect(screen.queryByRole('dialog',{name:'تقویم شمسی'})).toBeNull());
 expect(screen.getByRole('dialog',{name:'پذیرش و ارجاع'})).toBeTruthy();
 await waitFor(()=>expect(document.activeElement).toBe(trigger));
 fireEvent.keyDown(trigger,{key:'Escape'});
 await waitFor(()=>expect(screen.queryByRole('dialog',{name:'پذیرش و ارجاع'})).toBeNull());
});

it('keeps the real acceptance dialog open on outside clicks while retaining calendar selection and Cancel',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify([{id:9,full_name:'کارشناس آزمایشی',role:'AGENT'}]))));
 const onClose=vi.fn();render(<AcceptPropertyLeadDialog record={{id:42,code:'I-42',version:1,created_by:9}} csrfToken="" subjectType="inquiry" onClose={onClose} onAccepted={()=>undefined}/>);
 await screen.findByText('کارشناس آزمایشی');
 fireEvent.click(screen.getByRole('button',{name:'انتخاب تاریخ'}));
 const calendar=await screen.findByRole('dialog',{name:'تقویم شمسی'});
 expect(getComputedStyle(calendar).pointerEvents).toBe('auto');
 fireEvent.click(within(calendar).getByRole('button',{name:'امروز'}));
 await waitFor(()=>expect(screen.queryByRole('dialog',{name:'تقویم شمسی'})).toBeNull());
 const parent=screen.getByRole('dialog',{name:'پذیرش و ارجاع درخواست متقاضی'});
 expect((parent.querySelector('input[name="inbox_appraisal_due_at"]') as HTMLInputElement).value).toMatch(/^\d{4}-/);
 fireEvent.pointerDown(document.body,{pointerType:'mouse',button:0});fireEvent.click(document.body);
 expect(onClose).not.toHaveBeenCalled();
 expect(parent).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'انصراف'}));expect(onClose).toHaveBeenCalledTimes(1);
});
