// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { ToastContainer } from './ToastContainer';
import { toast } from '../../lib/utils';
import { Shell } from '../../../features/crm/components/CrmUIKit';

afterEach(() => { cleanup(); vi.useRealTimers(); });
it('keeps errors readable, deduplicates them, and allows manual dismissal', () => {
  vi.useFakeTimers();
  render(<ToastContainer />);
  act(() => {
    toast({ type: 'error', message: 'خطای آزمایشی سرور' });
    toast({ type: 'error', message: 'خطای آزمایشی سرور' });
  });
  act(() => { vi.advanceTimersByTime(5999); });
  expect(screen.getAllByRole('alert')).toHaveLength(1);
  expect(screen.getByText('خطای آزمایشی سرور')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'بستن پیام' }));
  expect(screen.queryByRole('alert')).toBeNull();
});
it('shows successful feedback for six seconds', () => {
  vi.useFakeTimers();
  render(<ToastContainer />);
  act(() => { toast({ type: 'success', message: 'ذخیره شد' }); });
  act(() => { vi.advanceTimersByTime(5999); });
  expect(screen.getByRole('status')).toBeTruthy();
  act(() => { vi.advanceTimersByTime(1); });
  expect(screen.queryByRole('status')).toBeNull();
});

it('announces CRM page errors through the shared toast', () => {
  render(<><ToastContainer /><Shell title="آزمایش" error="خطای آزمایشی صفحه">محتوا</Shell></>);
  expect(screen.getByRole('button', { name: 'بستن پیام' })).toBeTruthy();
  expect(screen.getAllByText('خطای آزمایشی صفحه')).toHaveLength(2);
});

it('delivers an initial child error even when the host mounts afterwards', () => {
  render(<><Shell title="آزمایش" error="خطای هنگام ورود صفحه">محتوا</Shell><ToastContainer /></>);
  expect(screen.getByRole('button', { name: 'بستن پیام' })).toBeTruthy();
  expect(screen.getAllByText('خطای هنگام ورود صفحه')).toHaveLength(2);
});

it('automatically dismisses errors after six seconds', () => {
  vi.useFakeTimers();
  render(<ToastContainer />);
  act(() => { toast({ type: 'error', message: 'خطای زمان‌دار' }); });
  act(() => { vi.advanceTimersByTime(5999); });
  expect(screen.getByRole('alert')).toBeTruthy();
  act(() => { vi.advanceTimersByTime(1); });
  expect(screen.queryByRole('alert')).toBeNull();
});

it('summarizes inline form errors in a toast and focuses the first field for correction', () => {
  vi.useFakeTimers();
  function FormWithInlineError() {
    const [showError, setShowError] = useState(false);
    return <form onSubmit={event => { event.preventDefault(); setShowError(true); }}>
      <label htmlFor="form-title">عنوان</label>
      <input id="form-title" aria-invalid={showError} />
      {showError ? <p className="text-destructive">عنوان الزامی است</p> : null}
      <button type="submit">ذخیره</button>
    </form>;
  }
  render(<><FormWithInlineError /><ToastContainer /></>);
  fireEvent.submit(screen.getByRole('button', { name: 'ذخیره' }).closest('form')!);
  act(() => { vi.advanceTimersByTime(0); });
  expect(screen.getByRole('alert').textContent).toContain('عنوان الزامی است');
  fireEvent.click(screen.getByRole('button', { name: 'رفتن به اولین خطا' }));
  expect(document.activeElement).toBe(screen.getByLabelText('عنوان'));
});

 it('does not announce guidance as an error and keeps correction editable', () => {
  vi.useFakeTimers();
  render(<><form onSubmit={event => event.preventDefault()}>
    <label htmlFor="hinted-title">عنوان</label>
    <input id="hinted-title" aria-invalid="true" aria-describedby="title-hint title-error" defaultValue="مقدار قبلی" />
    <p id="title-hint">راهنما: نام کامل را بنویسید</p>
    <p id="title-error" className="text-destructive">عنوان معتبر نیست</p>
    <button type="submit">اصلاح</button>
  </form><ToastContainer /></>);
  fireEvent.submit(screen.getByRole('button', { name: 'اصلاح' }).closest('form')!);
  act(() => { vi.advanceTimersByTime(0); });
  expect(screen.getByRole('alert').textContent).toContain('عنوان معتبر نیست');
  expect(screen.getByRole('alert').textContent).not.toContain('راهنما:');
  fireEvent.click(screen.getByRole('button', { name: 'رفتن به اولین خطا' }));
  const input = screen.getByLabelText('عنوان') as HTMLInputElement;
  expect(document.activeElement).toBe(input);
  expect(input.value).toBe('مقدار قبلی');
  fireEvent.change(input, { target: { value: 'مقدار اصلاح‌شده' } });
  expect(input.value).toBe('مقدار اصلاح‌شده');
});

it('suppresses the browser validation bubble while preserving localized invalid feedback', () => {
  vi.useFakeTimers();
  render(<><form><label htmlFor="required-name">نام</label><input id="required-name" required /></form><ToastContainer /></>);
  const input = screen.getByLabelText('نام');
  const event = new Event('invalid', { cancelable: true });
  fireEvent(input, event);
  expect(event.defaultPrevented).toBe(true);
  act(() => { vi.advanceTimersByTime(0); });
  expect(screen.getByRole('alert').textContent).toContain('نام: این فیلد الزامی است.');
  expect((input as HTMLInputElement).validity.valid).toBe(false);
});

it('dismisses actionable errors after six seconds', () => {
 vi.useFakeTimers(); render(<ToastContainer />);
 act(()=>toast({type:'error',message:'انتخاب کارشناس ممکن نیست.',action:{label:'بررسی کارشناس',onClick:vi.fn()}}));
 act(()=>vi.advanceTimersByTime(5999));expect(screen.getByRole('alert')).toBeTruthy();
 act(()=>vi.advanceTimersByTime(1));expect(screen.queryByRole('alert')).toBeNull();
});
it('runs a correction action before its six-second deadline',()=>{
 vi.useFakeTimers();const correct=vi.fn();render(<ToastContainer/>);
 act(()=>toast({type:'error',message:'خطای قابل اصلاح',action:{label:'اصلاح',onClick:correct}}));
 fireEvent.click(screen.getByRole('button',{name:'اصلاح'}));expect(correct).toHaveBeenCalledOnce();expect(screen.queryByRole('alert')).toBeNull();
});
it('dismisses warnings after six seconds too',()=>{
 vi.useFakeTimers();render(<ToastContainer/>);act(()=>toast({type:'warning',message:'هشدار آزمایشی'}));
 act(()=>vi.advanceTimersByTime(5999));expect(screen.getByRole('alert')).toBeTruthy();act(()=>vi.advanceTimersByTime(1));expect(screen.queryByRole('alert')).toBeNull();
});
it('does not report a required marker as a failed operation after a valid submit',()=>{
 vi.useFakeTimers();
 render(<><form onSubmit={event=>event.preventDefault()}><label>مهلت<span className="text-destructive">*</span><input defaultValue="معتبر"/></label><button type="submit">ثبت معتبر</button></form><ToastContainer/></>);
 fireEvent.submit(screen.getByRole('button',{name:'ثبت معتبر'}).closest('form')!);
 act(()=>vi.advanceTimersByTime(0));
 expect(screen.queryByText('عملیات انجام نشد')).toBeNull();expect(screen.queryByRole('alert')).toBeNull();
});
