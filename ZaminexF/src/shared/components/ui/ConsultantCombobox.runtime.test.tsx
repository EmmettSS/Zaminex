// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as Dialog from '@radix-ui/react-dialog';
import { ConsultantCombobox } from './ConsultantCombobox';
afterEach(cleanup);
it('opens outside the clipped modal content and selects without dismissing the modal', async () => {
 const change=vi.fn(); const close=vi.fn();
 render(<Dialog.Root open onOpenChange={close}><Dialog.Portal><Dialog.Overlay/><Dialog.Content aria-describedby={undefined} style={{overflow:'auto'}}><Dialog.Title>مودال آزمایشی</Dialog.Title><ConsultantCombobox value="" onChange={change} consultants={[{id:1,full_name:'کارشناس آزمایشی',role:'AGENT'}]}/></Dialog.Content></Dialog.Portal></Dialog.Root>);
 const modal=screen.getByRole('dialog',{name:'مودال آزمایشی'});
 fireEvent.click(screen.getByRole('button',{name:'انتخاب کارشناس…'}));
 const search=await screen.findByPlaceholderText('جستجوی نام، نقش، شعبه…');
 expect(modal.contains(search)).toBe(false);
 fireEvent.change(search,{target:{value:'آزمایشی'}});
 fireEvent.click(screen.getByRole('button',{name:/کارشناس آزمایشی/}));
 expect(change).toHaveBeenCalledWith('1');
 await waitFor(()=>expect(screen.queryByPlaceholderText('جستجوی نام، نقش، شعبه…')).toBeNull());
 expect(screen.getByRole('dialog',{name:'مودال آزمایشی'})).toBeTruthy();
 expect(close).not.toHaveBeenCalled();
});
it('Escape closes only the picker and returns focus to its trigger', async () => {
 const close=vi.fn();
 render(<Dialog.Root open onOpenChange={close}><Dialog.Portal><Dialog.Content aria-describedby={undefined}><Dialog.Title>مودال آزمایشی</Dialog.Title><ConsultantCombobox value="" onChange={vi.fn()} consultants={[]}/></Dialog.Content></Dialog.Portal></Dialog.Root>);
 const trigger=screen.getByRole('button',{name:'انتخاب کارشناس…'});
 fireEvent.click(trigger);
 const search=await screen.findByPlaceholderText('جستجوی نام، نقش، شعبه…');
 fireEvent.keyDown(search,{key:'Escape'});
 await waitFor(()=>expect(screen.queryByPlaceholderText('جستجوی نام، نقش، شعبه…')).toBeNull());
 expect(close).not.toHaveBeenCalled();
 await waitFor(()=>expect(document.activeElement).toBe(trigger));
});

it('chooses by Enter without submitting the enclosing form', async () => {
 const submit=vi.fn(event=>event.preventDefault());const change=vi.fn();
 render(<form onSubmit={submit}><ConsultantCombobox value="" onChange={change} consultants={[{id:1,full_name:'کارشناس آزمایشی',role:'AGENT'}]}/></form>);
 fireEvent.click(screen.getByRole('button',{name:'انتخاب کارشناس…'}));
 const search=await screen.findByPlaceholderText('جستجوی نام، نقش، شعبه…');
 fireEvent.keyDown(search,{key:'Enter'});
 expect(change).toHaveBeenCalledWith('1');
 expect(submit).not.toHaveBeenCalled();
});

it('connects an assignment error to the picker and displays it as an alert', () => {
 render(<ConsultantCombobox label="کارشناس مسئول" value="" onChange={vi.fn()} consultants={[]} error="فهرست کارشناسان در دسترس نیست." />);
 const trigger=screen.getByLabelText('کارشناس مسئول');
 expect(trigger.getAttribute('aria-invalid')).toBe('true');
 expect(document.getElementById(trigger.getAttribute('aria-describedby')!)?.textContent).toBe('فهرست کارشناسان در دسترس نیست.');
 expect(screen.getByRole('alert')).toBeTruthy();
});

it('shows a person name and never substitutes a login when the name is missing', async () => {
 render(<ConsultantCombobox value="" onChange={vi.fn()} consultants={[
  {id:1,full_name:'کیمیا یزدانی',user:{username:'staff4',role:'AGENT'}},
  {id:2,user:{username:'staff5',role:'AGENT'}},
 ]}/>);
 fireEvent.click(screen.getByRole('button',{name:'انتخاب کارشناس…'}));
 expect(await screen.findByRole('button',{name:/کیمیا یزدانی/})).toBeTruthy();
 expect(screen.getByRole('button',{name:/کارشناس نامشخص/})).toBeTruthy();
 expect(screen.queryByText('staff4')).toBeNull();
 expect(screen.queryByText('staff5')).toBeNull();
});

it('shows range membership beside the role and searches by range', async () => {
 render(<ConsultantCombobox value="" onChange={vi.fn()} consultants={[{id:7,full_name:'کارشناس آزمایشی رنج',role:'AGENT',range_names:['فروش','اجاره']}]}/>);
 fireEvent.click(screen.getByRole('button',{name:'انتخاب کارشناس…'}));
 expect(await screen.findByText('کارشناس، رنج [فروش | اجاره]')).toBeTruthy();
 fireEvent.change(screen.getByPlaceholderText('جستجوی نام، نقش، شعبه…'),{target:{value:'اجاره'}});
 expect(screen.getByRole('button',{name:/کارشناس آزمایشی رنج/})).toBeTruthy();
});
