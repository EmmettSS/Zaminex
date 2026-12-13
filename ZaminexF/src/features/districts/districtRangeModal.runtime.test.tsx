// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { DistrictRangePicker } from './components/DistrictRangePicker';
afterEach(()=>{cleanup(); vi.unstubAllGlobals();});
function Harness(){
  const [ids,setIds]=useState<number[]|null>(null);
  return <><DistrictRangePicker csrfToken="" value={ids} onChange={setIds} disabled={false}/><output aria-label="انتخاب نهایی">{JSON.stringify(ids)}</output></>;
}
function setup(){
  vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify([{id:11,name:'رنج اول آزمایشی'},{id:12,name:'رنج دوم آزمایشی'}]))));
  render(<Harness/>);
}
async function open(){
  fireEvent.click(screen.getByRole('checkbox',{name:'افزودن خودکار به رنج‌ها'}));
  const modal=await screen.findByRole('dialog',{name:'انتخاب رنج‌ها'});
  await within(modal).findByRole('checkbox',{name:'رنج اول آزمایشی'});
  return modal;
}
it('opens choices only inside the modal and keeps a compact editable summary',async()=>{
  setup(); const modal=await open();
  fireEvent.click(within(modal).getByRole('checkbox',{name:'رنج اول آزمایشی'}));
  fireEvent.click(within(modal).getByRole('button',{name:'تأیید انتخاب‌ها'}));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.queryByRole('checkbox',{name:'رنج اول آزمایشی'})).toBeNull();
  expect(screen.getByText('رنج اول آزمایشی')).toBeTruthy();
  expect(screen.getByRole('button',{name:'ویرایش رنج‌ها'})).toBeTruthy();
});
it('reopens selections and permits adding and removing before final submission',async()=>{
  setup(); let modal=await open();
  fireEvent.click(within(modal).getByRole('checkbox',{name:'رنج اول آزمایشی'}));
  fireEvent.click(within(modal).getByRole('button',{name:'تأیید انتخاب‌ها'}));
  fireEvent.click(screen.getByRole('button',{name:'ویرایش رنج‌ها'}));
  modal=screen.getByRole('dialog');
  expect((within(modal).getByRole('checkbox',{name:'رنج اول آزمایشی'}) as HTMLInputElement).checked).toBe(true);
  fireEvent.click(within(modal).getByRole('checkbox',{name:'رنج اول آزمایشی'}));
  fireEvent.click(within(modal).getByRole('checkbox',{name:'رنج دوم آزمایشی'}));
  fireEvent.click(within(modal).getByRole('button',{name:'تأیید انتخاب‌ها'}));
  expect(screen.getByLabelText('انتخاب نهایی').textContent).toBe('[12]');
  expect(screen.queryByText('رنج اول آزمایشی')).toBeNull();
  expect(screen.getByText('رنج دوم آزمایشی')).toBeTruthy();
});
it('turns the option off when the empty modal is dismissed',async()=>{
  setup(); const modal=await open();
  fireEvent.click(within(modal).getByRole('button',{name:'بستن پنجره'}));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect((screen.getByRole('checkbox',{name:'افزودن خودکار به رنج‌ها'}) as HTMLInputElement).checked).toBe(false);
  expect(screen.getByLabelText('انتخاب نهایی').textContent).toBe('null');
});
it('keeps selected ranges when dismissed with Escape',async()=>{
  setup(); const modal=await open();
  fireEvent.click(within(modal).getByRole('checkbox',{name:'رنج اول آزمایشی'}));
  fireEvent.keyDown(document,{key:'Escape'});
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByLabelText('انتخاب نهایی').textContent).toBe('[11]');
});
it('searches inside the modal without discarding previously selected ranges',async()=>{
  setup(); const modal=await open();
  fireEvent.click(within(modal).getByRole('checkbox',{name:'رنج اول آزمایشی'}));
  fireEvent.change(within(modal).getByLabelText('جست‌وجوی رنج'),{target:{value:'دوم'}});
  expect(within(modal).queryByRole('checkbox',{name:'رنج اول آزمایشی'})).toBeNull();
  fireEvent.click(within(modal).getByRole('checkbox',{name:'رنج دوم آزمایشی'}));
  fireEvent.click(within(modal).getByRole('button',{name:'تأیید انتخاب‌ها'}));
  expect(screen.getByLabelText('انتخاب نهایی').textContent).toBe('[11,12]');
});
