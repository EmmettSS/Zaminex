import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import {afterEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {PropertyRequesterCard} from './components/PropertyRequesterCard';

afterEach(()=>{cleanup();vi.restoreAllMocks();});
describe('اطلاعات تماس درخواست‌دهنده',()=>{
 it('نام و تماس را بدون درخواست جدا نمایش می‌دهد و شماره فارسی قابل تماس است',()=>{
  const fetcher=vi.spyOn(globalThis,'fetch');
  render(<PropertyRequesterCard name="معرف آزمایشی" phone="۰۹۱۲۱۲۳۴۵۶۷"/>);
  expect(screen.getByText('معرف آزمایشی')).toBeTruthy();
  expect(screen.getByRole('link',{name:'تماس با درخواست‌دهنده'}).getAttribute('href')).toBe('tel:09121234567');
  expect(fetcher).not.toHaveBeenCalled();
 });
 it('بدون شماره اقدام تماس یا کپی ندارد',()=>{
  render(<PropertyRequesterCard name="درخواست‌دهنده آزمایشی"/>);
  expect(screen.getByText('شماره تماس ثبت نشده')).toBeTruthy();
  expect(screen.queryByRole('link')).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
 });
 it('شماره را کپی و نتیجه را اعلام می‌کند',async()=>{
  const writeText=vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator,'clipboard',{value:{writeText},configurable:true});
  render(<PropertyRequesterCard phone="09121234567"/>);
  fireEvent.click(screen.getByRole('button',{name:'کپی شماره'}));
  await waitFor(()=>expect(screen.getByRole('status').textContent).toContain('شماره تماس کپی شد.'));
  expect(writeText).toHaveBeenCalledWith('09121234567');
 });
 it('شکست کپی را اعلام و شماره را برای انتخاب دستی حفظ می‌کند',async()=>{
  Object.defineProperty(navigator,'clipboard',{value:{writeText:vi.fn().mockRejectedValue(new Error('denied'))},configurable:true});
  render(<PropertyRequesterCard phone="09121234567"/>);
  fireEvent.click(screen.getByRole('button',{name:'کپی شماره'}));
  await waitFor(()=>expect(screen.getByRole('alert').textContent).toContain('کپی انجام نشد'));
  expect(screen.getByText('09121234567')).toBeTruthy();
 });
});
